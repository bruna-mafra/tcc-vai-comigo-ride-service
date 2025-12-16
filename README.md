# 🚗 Ride Service - Vai Comigo

O **Ride Service** implementa a lógica de domínio para caronas no Vai Comigo através de um microsserviço production-ready que:

- **Gerencia o ciclo de vida de caronas**: criação, edição, cancelamento, histórico
- **Implementa reserva de vagas com garantias ACID**: Múltiplas requisições simultâneas não causam double-booking
- **Fornece buscas geoespaciais**: Localização de caronas dentro de raios configuráveis
- **Publica eventos de domínio**: Integração assíncrona com outros microsserviços via Kafka
- **Implementa padrões de cache**: Alta performance em leituras frequentes
- **Garante rastreabilidade**: Correlation IDs através de toda a stack distribuída

---

## 🏗️ Arquitetura de Sistemas

### Estrutura de Diretórios

```
ride-service/
├── src/
│   ├── modules/
│   │   ├── rides/              # Domínio de Caronas (CRUD, buscas)
│   │   │   ├── controllers/    # Handlers HTTP
│   │   │   ├── services/       # Lógica de negócio
│   │   │   ├── repositories/   # Queries e mutações no DB
│   │   │   ├── dtos/           # Validação e serialização
│   │   │   └── entities/       # Modelos de domínio
│   │   │
│   │   ├── reservations/       # Domínio de Reservas (ACID + lock otimista)
│   │   │   ├── controllers/
│   │   │   ├── services/
│   │   │   ├── repositories/
│   │   │   └── dtos/
│   │   │
│   │   ├── health/             # Liveness/Readiness probes
│   │   │   ├── controllers/
│   │   │   └── services/
│   │   │
│   │   └── common/             # Infraestrutura compartilhada
│   │       ├── guards/         # AuthGuard, RoleGuard
│   │       ├── filters/        # Global exception handling
│   │       ├── middleware/     # Correlation ID
│   │       ├── exceptions/     # Exceções de domínio
│   │       └── logger/         # Logging estruturado
│   │
│   ├── infra/                  # Camada de infraestrutura
│   │   ├── db/                 # Prisma + lifecycle hooks
│   │   ├── cache/              # Redis abstraído
│   │   └── kafka/              # Producer/Consumer abstraído
│   │
│   ├── config/                 # Configurações por ambiente
│   │
│   ├── app.module.ts           # Root module (import de tudo)
│   └── main.ts                 # Bootstrap da aplicação
│
├── prisma/
│   ├── schema.prisma           # Definição de entidades ORM
│   └── migrations/             # Histórico de schemas
│
└── test/                       # Testes unitários
```

### Padrão Arquitetural: Onion Architecture

A arquitetura segue o padrão **Onion Architecture** com isolamento claro de responsabilidades:

```
┌─────────────────────────────────────────┐
│  HTTP Layer (Controllers)               │ ← Apresentação
│  └─ Validação DTO                       │
│                                         │
│  ┌───────────────────────────────────┐  │
│  │ Application Layer (Services)       │  │ ← Orquestração
│  │ └─ Lógica de negócio              │  │
│  │ └─ Transações                     │  │
│  │                                   │  │
│  │  ┌─────────────────────────────┐  │  │
│  │  │ Domain Layer                 │  │  │ ← Regras de negócio
│  │  │ └─ Entidades                 │  │  │
│  │  │ └─ Aggregates                │  │  │
│  │  │ └─ Value Objects             │  │  │
│  │  │                              │  │  │
│  │  │  ┌──────────────────────┐    │  │  │
│  │  │  │ Persistence (Repository) │  │  │ ← Abstração
│  │  │  │ └─ Prisma ORM       │    │  │  │
│  │  │  └──────────────────────┘    │  │  │
│  │  └─────────────────────────────┘  │  │
│  └───────────────────────────────────┘  │
│                                         │
│  External Services (Infraestrutura)     │ ← Adapters
│  └─ PostgreSQL, Redis, Kafka            │
└─────────────────────────────────────────┘
```

### Fluxo de Requisição (Request → Response)

```
HTTP Request
    ↓
[1] Controller
    ├─ Extrai headers (x-user-id, x-correlation-id)
    ├─ Valida DTO (class-validator)
    ├─ Checksum de autorização (AuthGuard)
    ↓
[2] Service
    ├─ Carrega dados do banco/cache
    ├─ Executa lógica de negócio
    ├─ Gerencia transações
    ├─ Invalida caches
    ├─ Publica eventos Kafka
    ↓
[3] Repository (abstração de dados)
    ├─ Executa queries Prisma
    ├─ Trata locks otimistas
    ├─ Retorna Entities
    ↓
[4] Response
    ├─ Serializa para DTO
    ├─ Injeta correlationId
    └─ 200/201/400/409...
```

**Exemplo: POST /reservations (com ACID)**

```
Cliente: POST /reservations
  ↓
Controller recebe DTO { rideId, passengerId, pickup, dropoff }
  ↓
Service chama repository.createReservation()
  ↓
Repository executa Prisma.$transaction():
  
  ┌─────────────────────────────────────┐
  │ TRANSACTION START                   │
  ├─────────────────────────────────────┤
  │ 1. SELECT * FROM Ride               │
  │    WHERE id = ? AND version = ?     │ ← Versão esperada
  │                                     │
  │ 2. UPDATE Ride                      │
  │    SET seatsAvailable--,            │
  │        version++                    │
  │    WHERE id = ? AND version = ?     │ ← Atomic check
  │                                     │
  │ 3. INSERT INTO RideReservation      │
  │    (...) VALUES (...)               │
  │                                     │
  │ COMMIT                              │
  └─────────────────────────────────────┘
  
  ↓ Sucesso: vaga reservada, evento publicado
  ↓ Falha (version mismatch): evento retry publicado, cliente recebe 409
```

---

## 💾 Stack Tecnológico

### Runtime & Linguagem
- **Node.js 18+**: Runtime JavaScript/TypeScript assíncrono
- **TypeScript 5.3+**: Type-safe com strict mode habilitado

### Framework Web
- **NestJS 10.3+**: Framework opinionado com:
  - Injeção de dependência (IoC container)
  - Decoradores para roteamento e validação
  - Middleware, Guards, Filters como first-class citizens
  - Suporte nativo a async/await

### Persistence Layer
- **Prisma 5.7+**: ORM type-safe com:
  - Schema declarativo (.prisma)
  - Auto-migrations
  - Transactions com isolamento configurável
  - Query builder type-safe
- **PostgreSQL 16+**: Banco relacional com:
  - Constraints de integridade referencial
  - Índices geoespaciais
  - ACID guarantees
  - Connection pooling

### Caching
- **Redis 7+**: In-memory data store com:
  - TTL automático para invalidação
  - Pattern matching para bulk operations
  - LRU eviction policy
  - ~100µs latência de acesso

### Mensageria
- **KafkaJS 2.2+**: Cliente Kafka com:
  - Producer: publish events
  - Consumer: subscribe to topics com group management
  - Offset commits para exactly-once semantics
  - Retry em caso de erro de broker

### Validação & Serialização
- **class-validator 0.14+**: Decoradores para validação de DTOs
- **class-transformer 0.5+**: Serialização/desserialização de objetos
- **Tipos TypeScript**: Runtime type checking via decorators

### Testes
- **Jest 29.7+**: Test framework com:
  - Unit tests para services/repositories
  - Mocking de dependências
  - Coverage reports
  - Snapshot testing

### Build & Deploy
- **Docker**: Containerização multi-stage para otimização
- **Docker Compose**: Orquestração local (PostgreSQL, Redis, Kafka, Zookeeper)

---

## 📐 Padrões e Princípios

### Padrões de Design Utilizados

#### 1. **Dependency Injection**
Todos os componentes recebem dependências via construtor (NestJS provider pattern):
```typescript
@Injectable()
export class RideService {
  constructor(
    private readonly rideRepository: RideRepository,
    private readonly cacheService: CacheService,
    private readonly kafkaService: KafkaService,
  ) {}
}
```
**Benefício**: Testabilidade, desacoplamento, inversão de controle.

#### 2. **Repository Pattern**
Abstração da persistence layer separa lógica de negócio de queries:
```typescript
// Service: O que fazer
async createRide(driverId, dto) {
  const ride = await this.rideRepository.create(driverId, dto);
}

// Repository: Como fazer
async create(driverId, dto) {
  return this.prisma.ride.create({ data: {...} });
}
```
**Benefício**: Facilita troca de banco de dados, testes com mocks.

#### 3. **CQRS Leve**
Reads e writes em fluxos separados:
- **Writes**: Repository executa mutações, publica eventos
- **Reads**: Cache consulta Redis primeiro, fallback para DB

#### 4. **Optimistic Locking**
Concorrência sem locks de database:
```typescript
// Ride tem campo 'version'
UPDATE Ride SET version = version + 1 
WHERE id = ? AND version = ?  // ← versão esperada

// Se ninguém mudou, sucesso. Se mudou: P2025 (no record found)
```
**Benefício**: Escalabilidade, sem deadlocks, detecção de conflitos.

#### 5. **Event Sourcing (Partial)**
Eventos de domínio publicados no Kafka para integração assíncrona:
```
ride.created → Notificação
ride.reserved → Aviso ao motorista
ride.cancelled → Reembolso
```
**Benefício**: Auditoria, integração loose-coupled, replay de eventos.

#### 6. **Circuit Breaker Pattern**
Não explicito no código, mas estruturado para Resilience4j em produção:
- Falha no Kafka? Fila local + retry
- Falha no Redis? Log de warning, fallback para DB
- Falha no DB? Retorna 503 Service Unavailable

#### 7. **Correlation ID (Distributed Tracing)**
UUID propagado através de toda a stack:
```
Client → Middleware (gera/extrai de header)
       → Service (injeta em logs)
       → Repository (injeta em eventos)
       → Response (retorna em header)
```
**Benefício**: Rastreamento de requisições em arquitetura distribuída.

### Princípios SOLID

| Princípio | Aplicação |
|-----------|-----------|
| **S**ingle Responsibility | Cada service/repository tem uma função |
| **O**pen/Closed | Extensível via herança/interfaces |
| **L**iskov Substitution | DTOs e interfaces substituíveis |
| **I**nterface Segregation | Interfaces pequenas e específicas |
| **D**ependency Inversion | Dependências injetadas, não hardcoded |

---

## 🏢 Camadas da Aplicação

### Camada 1: HTTP (Controllers)
```typescript
@Controller('rides')
export class RidesController {
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createRide(
    @Body() createRideDTO: CreateRideDTO,  // ← Validado automaticamente
    @Headers('x-user-id') driverId: string,
  ) {
    return this.rideService.createRide(driverId, createRideDTO);
  }
}
```

**Responsabilidades**:
- ✅ Receber requisição HTTP
- ✅ Validar DTO via class-validator
- ✅ Extrair headers/params/query
- ✅ Delegar para service
- ✅ Serializar resposta

**Não faz**:
- ❌ Lógica de negócio
- ❌ Acesso direto ao BD
- ❌ Cache management

### Camada 2: Application (Services)
```typescript
@Injectable()
export class RideService {
  async createRide(driverId: string, createRideDTO: CreateRideDTO) {
    // 1. Validação de negócio
    // 2. Carrega dados
    // 3. Executa lógica
    // 4. Persiste
    // 5. Publica evento
    // 6. Invalida cache
  }
}
```

**Responsabilidades**:
- ✅ Validações de negócio
- ✅ Orquestração de fluxo
- ✅ Transações
- ✅ Invalidação de cache
- ✅ Publicação de eventos

**Não faz**:
- ❌ Queries diretas ao BD
- ❌ Responder HTTP

### Camada 3: Domain (Repositories)
```typescript
@Injectable()
export class RideRepository {
  async create(driverId: string, dto: CreateRideDTO): Promise<Ride> {
    return this.prisma.ride.create({
      data: { driverId, ...dto },
    });
  }
}
```

**Responsabilidades**:
- ✅ Executar queries Prisma
- ✅ Aplicar índices
- ✅ Gerenciar transações
- ✅ Tratar constraints

**Não faz**:
- ❌ Lógica de negócio
- ❌ Orquestração

### Camada 4: Infrastructure (Adaptadores)
```typescript
// Prisma Service - Database connection
@Injectable()
export class PrismaService extends PrismaClient {
  async onModuleInit() {
    await this.$connect();
  }
}

// Cache Service - Redis abstração
@Injectable()
export class CacheService {
  async get<T>(key: string): Promise<T | null> {
    const value = await this.redis.get(key);
    return value ? JSON.parse(value) : null;
  }
}

// Kafka Service - Message broker
@Injectable()
export class KafkaService {
  async publishEvent(topic: string, event: DomainEvent) {
    await this.producer.send({ topic, messages: [...] });
  }
}
```

**Responsabilidades**:
- ✅ Conectar a recursos externos
- ✅ Implementar protocolos
- ✅ Error handling específico
- ✅ Lifecycle management

---

## 💿 Gestão de Estado e Persistência

### Schema de Dados

#### Entidade: Ride (Carona)
```
┌─────────────────────────────────────────────┐
│ Ride                                        │
├─────────────────────────────────────────────┤
│ id: UUID (PK)                               │ ← Identificador único
│ driverId: UUID (FK → User)                  │ ← Quem ofereceu
│ originText: String                          │ ← "Faculdade de Tech..."
│ originLat: Decimal(9,6)                     │ ← Latitude origem
│ originLng: Decimal(9,6)                     │ ← Longitude origem
│ destinationText: String                     │ ← "Vila Mariana"
│ destinationLat: Decimal(9,6)                │ ← Latitude destino
│ destinationLng: Decimal(9,6)                │ ← Longitude destino
│ departureAt: DateTime                       │ ← Data/hora da partida
│ seatsTotal: Int                             │ ← Ex: 4 vagas
│ seatsAvailable: Int                         │ ← Ex: 2 disponíveis
│ status: Enum (SCHEDULED|IN_PROGRESS|...)   │ ← Estado da carona
│ version: Int (default 0)                    │ ← Lock otimista
│ createdAt: DateTime (auto)                  │ ← Timestamp criação
│ updatedAt: DateTime (auto)                  │ ← Timestamp atualização
│ description: String (nullable)              │ ← Info adicional
└─────────────────────────────────────────────┘

Índices:
  - (driverId, status) - buscar caronas do motorista
  - (departureAt) - filtrar por data
  - (originLat, originLng) - queries geoespaciais
  - (status) - contar ativas/canceladas
```

#### Entidade: RideReservation (Reserva)
```
┌──────────────────────────────────────────┐
│ RideReservation                          │
├──────────────────────────────────────────┤
│ id: UUID (PK)                            │
│ rideId: UUID (FK → Ride, CASCADE)        │ ← Qual carona
│ passengerId: UUID (FK → User)            │ ← Quem reservou
│ status: Enum (REQUESTED|CONFIRMED|...)  │
│ pickupText: String                       │ ← Local de busca
│ dropoffText: String                      │ ← Local de entrega
│ createdAt: DateTime                      │
│ updatedAt: DateTime                      │
└──────────────────────────────────────────┘

Índices:
  - (rideId, status) - vagas por carona
  - (passengerId) - reservas do passageiro
  - (rideId, passengerId, UNIQUE) - evitar duplicatas
```

### Fluxo de Transação ACID

Quando um passageiro reserva uma vaga:

```
┌─ TRANSACTION START ────────────────────┐
│                                        │
│ BEGIN TRANSACTION                      │
│ ISOLATION LEVEL: REPEATABLE READ       │ ← Evita phantoms
│                                        │
│ 1. SELECT * FROM Ride                  │
│    WHERE id = 'ride-123'               │
│    → { seatsAvailable: 2, version: 3 } │
│                                        │
│ 2. UPDATE Ride SET                     │
│    seatsAvailable = 1,                 │
│    version = 4                         │
│    WHERE id = 'ride-123'               │
│      AND version = 3                   │ ← Optimistic lock
│    → 1 row affected (sucesso!)         │
│      OU 0 rows affected (conflito!)    │
│                                        │
│ 3. INSERT INTO RideReservation         │
│    (id, rideId, passengerId, status)   │
│    VALUES (...)                        │
│    → 1 row inserted                    │
│                                        │
│ COMMIT                                 │
│                                        │
└────────────────────────────────────────┘
```

**Cenário de Conflito (Double-Booking)**:

```
Timeline:
─────────────────────────────────────────────
T1: Passageiro A lê ride-123 (version: 3, seats: 2)
T2: Passageiro B lê ride-123 (version: 3, seats: 2)
T3: Passageiro A UPDATE (version: 3→4, seats: 2→1) ✓ Sucesso
T4: Passageiro B UPDATE (version: 3→4, seats: ?)
    ✗ WHERE version = 3 não encontra (agora é 4)
    → Exception P2025 (record not found)
    → Evento RESERVATION_RETRY publicado
    → Passageiro B recebe 409 Conflict
```

---

## 📨 Processamento de Eventos

### Eventos de Domínio Publicados

| Evento | Tópico | Ocasião |
|--------|--------|---------|
| `ride.created` | `rides` | Motorista cria carona |
| `ride.updated` | `rides` | Motorista edita seatsTotal/description |
| `ride.cancelled` | `rides` | Motorista cancela (status→CANCELLED) |
| `ride.reserved` | `reservations` | Passageiro faz reserva com sucesso |
| `ride.reservation_cancelled` | `reservations` | Passageiro cancela reserva |
| `ride.reservation.retry` | `reservation-retries` | Falha de concorrência detectada |

### Estrutura de Evento no Kafka

```json
{
  "event": "ride.created",
  "timestamp": "2025-01-15T10:30:00.000Z",
  "data": {
    "rideId": "ride-123",
    "driverId": "driver-456",
    "seatsTotal": 4,
    "departureAt": "2025-01-20T14:00:00Z"
  },
  "headers": {
    "correlation-id": "corr-789",
    "event-type": "ride.created",
    "timestamp": 1705317000000,
    "source": "ride-service"
  }
}
```

### Consumer Automático de Retries

O Ride Service se inscreve automaticamente no tópico `reservation-retries`:

```typescript
@Injectable()
export class KafkaService implements OnModuleInit {
  async onModuleInit() {
    await this.consumer.subscribe({ topic: 'reservation-retries' });
    await this.consumer.run({
      eachMessage: async ({ message }) => {
        // Reprocessa reserva que falhou por concorrência
        // Com backoff exponencial
      },
    });
  }
}
```

---

## 🎯 Estratégias de Cache

### Redis como L1 Cache

O Redis funciona como cache de primeira camada (L1), reduzindo queries ao PostgreSQL:

#### Padrão de Chaves

```
ride:{id}                           # Carona individual
  TTL: 180 segundos
  Invalidação: Quando ride é criada/editada/cancelada
  
ride:search:{key_hash}              # Resultado de busca
  TTL: 180 segundos
  Invalidação: Pattern matching (delByPattern ride:search:*)
```

### LRU (Least Recently Used) Policy

Quando Redis atinge `CACHE_LRU_MAX_ITEMS` (padrão 10000):

```
1. Política: allkeys-lru
   → Redis evita chaves menos recentemente usadas
   
2. Exemplo:
   - Item A: usado há 5 min
   - Item B: usado há 30 seg
   - Limite atingido
   → Item A removido (EVICT)
   → Item B permanece
```

### Configuração e Trade-offs

| Config | Impacto | Recomendação |
|--------|---------|--------------|
| TTL baixo (60s) | Menos hits, mais consistência | Dev/Staging |
| TTL alto (600s) | Mais hits, dados stale | Prod com menos edições |
| LRU baixo (1000) | Menos memória, mais misses | Servidores limitados |
| LRU alto (50000) | Mais hits, mais RAM | Infraestrutura robusta |

---

## 📡 Observabilidade e Monitoramento

### Correlation ID: Distributed Tracing

Cada requisição recebe um ID único que atravessa toda a stack:

```
Cliente
  ├─ Header enviado: x-correlation-id: "corr-abc123"
  └─ OU novo gerado se ausente
       ↓
[Middleware] CorrelationIdMiddleware
  ├─ Extrai ou gera UUID
  ├─ Injeta em: req.correlationId
  └─ Response header: x-correlation-id
       ↓
[Service] LoggerService
  ├─ Prepend: [corr-abc123]
  └─ Todos os logs incluem ID
       ↓
[Repository] Eventos Kafka
  ├─ Header: { 'correlation-id': 'corr-abc123' }
  └─ Rastreável em downstream services
       ↓
Response
  └─ correlationId: "corr-abc123"
```

**Benefício em Arquitetura Distribuída**:
```
Req chega em API Gateway (corr-123)
  → Encaminha para Ride Service (corr-123)
  → Publica evento Kafka (corr-123)
  → Notification Service consome (corr-123)
  → Logs centralizados (ELK/DataDog) podem filtrar por corr-123
```

### Logs Estruturados

Cada log inclui contexto:

```typescript
this.logger.log(`[${correlationId}] Creating ride for driver ${driverId}`, {
  module: 'RideService',
  method: 'createRide',
  driverId,
  seatsTotal: 4,
  timestamp: new Date().toISOString(),
});

// Output:
// [corr-abc123] Creating ride for driver driver-456
// {module: "RideService", method: "createRide", driverId: "driver-456", seatsTotal: 4}
```

### Health Checks - Kubernetes

#### Liveness Probe (Está rodando?)
```
GET /health
Verifica:
  - Processo Node.js respondendo
  - Servidor HTTP ligado
  - Sem sinais de crash
```

#### Readiness Probe (Pronto para tráfego?)
```
GET /health/ready
Verifica:
  - Conexão com PostgreSQL (SELECT 1)
  - Conexão com Redis (PING)
  - Broker Kafka acessível
  
Status:
  ✅ up: Todos os checks ok
  ⚠️ degraded: Uma falha (ex: Redis down)
  ❌ down: Multiple failures (ex: DB e Redis down)
```

---

## 🔐 Padrões de Segurança

### SQL Injection Prevention

Prisma previne via parameterized queries:

```typescript
// SAFE: Prisma parametriza
const ride = await this.prisma.ride.findUnique({
  where: { id: userId }  // Parametrizado
});

// NUNCA fazer isso:
// const ride = await this.prisma.$queryRaw`SELECT * FROM Ride WHERE id = ${userId}`;
// Mesmo com Prisma, template string é risco
```

## 📚 Referências de Implementação

- **Arquitectura**: Onion Architecture + Repository Pattern
- **Persistência**: Prisma ORM com Transactions
- **Cache**: Redis com TTL e pattern invalidation
- **Mensageria**: KafkaJS com retry automático
- **Concorrência**: Optimistic locking via version field
- **Observabilidade**: Correlation IDs + Logs estruturados + Health checks
- **Testes**: Jest com mocks e coverage
- **Containerização**: Docker multi-stage + docker-compose


