# Real-Time Collaboration Backend

<div align="center">

![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![WebSocket](https://img.shields.io/badge/WebSocket-010101?style=for-the-badge&logo=socket.io&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)

**A production-grade, event-driven backend system enabling real-time collaborative document editing**

[Features](#-features) • [Architecture](#-architecture) • [Getting Started](#-getting-started) • [API Documentation](#-api-documentation)

</div>

---

## 🚀 Overview

This project implements a scalable real-time collaboration engine that allows multiple users to edit the same document simultaneously with consistent state synchronization—similar to Google Docs. Built with enterprise-grade patterns, the system leverages WebSockets for bi-directional communication, Redis Pub/Sub for cross-instance message propagation, and PostgreSQL for durable storage.

### Why This Matters

Real-time collaboration is a cornerstone of modern SaaS applications. This project demonstrates:
- **Distributed Systems Design**: Horizontally scalable architecture ready for production loads
- **Low-Latency Communication**: WebSocket-based real-time updates with minimal overhead
- **Fault Tolerance**: Stateless design with durable persistence layer
- **Clean Architecture**: Separation of concerns following industry best practices

---

## 🏗 Architecture

```
┌─────────────────┐
│     Clients     │
│  (WebSocket)    │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────┐
│   Load Balancer (Optional)      │
└────────┬────────────────────────┘
         │
    ┌────┴────┬─────────┬─────────┐
    ▼         ▼         ▼         ▼
┌────────┐ ┌────────┐ ┌────────┐ ...
│Node.js │ │Node.js │ │Node.js │
│  WS    │ │  WS    │ │  WS    │
│Instance│ │Instance│ │Instance│
└───┬────┘ └───┬────┘ └───┬────┘
    │          │          │
    └──────┬───┴──────┬───┘
           ▼          ▼
    ┌──────────────────────┐
    │   Redis Pub/Sub      │
    │  (Message Broker)    │
    └──────────┬───────────┘
               ▼
    ┌──────────────────────┐
    │    PostgreSQL        │
    │  (Document Storage)  │
    └──────────────────────┘
```

### Key Design Decisions

| Component | Technology | Rationale |
|-----------|-----------|-----------|
| **Transport** | WebSockets | Low-latency, full-duplex communication for real-time updates |
| **Message Bus** | Redis Pub/Sub | Enables horizontal scaling across multiple server instances |
| **Persistence** | PostgreSQL | ACID compliance for durable document storage |
| **Architecture** | Stateless | Facilitates auto-scaling and load distribution |
| **Pattern** | Event-Driven | Decoupled components for maintainability and extensibility |

---

## ✨ Features

- ✅ **Real-Time Collaboration**: Multiple users can edit documents simultaneously
- ✅ **Horizontal Scalability**: Redis Pub/Sub enables seamless multi-instance deployment
- ✅ **Persistent Storage**: All changes durably stored in PostgreSQL
- ✅ **Low Latency**: WebSocket-based communication for sub-100ms updates
- ✅ **Health Monitoring**: Built-in health check endpoints for orchestration
- ✅ **Clean Architecture**: Modular structure with separation of concerns
- ✅ **Production-Ready**: Designed with reliability and fault tolerance in mind

---

## 🛠 Tech Stack

**Runtime & Language**
- Node.js 18+
- TypeScript 5.x

**Core Framework**
- Express.js (HTTP server)
- ws (WebSocket implementation)

**Data Layer**
- PostgreSQL 15+ (Relational database)
- Redis 7+ (Pub/Sub & Caching)

**DevOps**
- Docker & Docker Compose
- ESLint & Prettier

---

## ⚙️ Getting Started

### Prerequisites

- Node.js 18+ and npm
- PostgreSQL 15+
- Redis 7+
- (Optional) Docker & Docker Compose

### 1️⃣ Clone the Repository

```bash
git clone https://github.com/tarunaddala/crdt-based-realtime-collab.git
cd realtime-collab
```

### 2️⃣ Install Dependencies

```bash
npm install
```

### 3️⃣ Configure Environment Variables

Create a `.env` file in the root directory:

```env
# Server Configuration
PORT=4000
NODE_ENV=development

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/collab_db

# Redis
REDIS_URL=redis://localhost:6379

# Optional: Security
JWT_SECRET=your_jwt_secret_key_here
```

### 4️⃣ Database Setup

Run the database migrations:

```bash
npm run migrate
```

### 5️⃣ Start the Development Server

```bash
npm run dev
```

The server will be running at:
```
http://localhost:4000
```

Verify the server health:
```bash
curl http://localhost:4000/health
```

### 🐳 Docker Setup (Alternative)

For a containerized setup:

```bash
docker-compose up -d
```

This will spin up Node.js, PostgreSQL, and Redis containers.

---

## 📡 API Documentation

### HTTP Endpoints

#### Health Check
```http
GET /health
```

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-02-14T10:30:00.000Z",
  "uptime": 3600,
  "services": {
    "database": "connected",
    "redis": "connected"
  }
}
```

### WebSocket Events

#### Client → Server

**Join Document**
```json
{
  "type": "join",
  "documentId": "doc-123",
  "userId": "user-456"
}
```

**Send Edit**
```json
{
  "type": "edit",
  "documentId": "doc-123",
  "userId": "user-456",
  "operation": {
    "position": 42,
    "action": "insert",
    "content": "Hello World"
  }
}
```

#### Server → Client

**Document Update**
```json
{
  "type": "update",
  "documentId": "doc-123",
  "userId": "user-789",
  "operation": {
    "position": 42,
    "action": "insert",
    "content": "Hello World"
  },
  "timestamp": "2024-02-14T10:30:00.000Z"
}
```

**User Joined**
```json
{
  "type": "user-joined",
  "documentId": "doc-123",
  "userId": "user-789",
  "activeUsers": ["user-456", "user-789"]
}
```

---

## 📂 Project Structure

```
realtime-collab/
├── src/
│   ├── config/              # Configuration files
│   │   ├── database.ts
│   │   └── redis.ts
│   ├── controllers/         # Request handlers
│   │   └── documentController.ts
│   ├── services/            # Business logic
│   │   ├── documentService.ts
│   │   └── collaborationService.ts
│   ├── websocket/           # WebSocket handlers
│   │   ├── connectionHandler.ts
│   │   └── messageHandler.ts
│   ├── routes/              # API routes
│   │   └── index.ts
│   ├── db/                  # Database schemas & migrations
│   │   ├── migrations/
│   │   └── models/
│   ├── types/               # TypeScript type definitions
│   │   └── index.ts
│   ├── utils/               # Helper functions
│   │   └── logger.ts
│   └── server.ts            # Application entry point
├── tests/                   # Test suites
│   ├── unit/
│   └── integration/
├── .env.example
├── .gitignore
├── docker-compose.yml
├── Dockerfile
├── package.json
├── tsconfig.json
└── README.md
```

---

## 🧠 Engineering Principles

This project demonstrates production-grade software engineering practices:

### Design Patterns
- **Event-Driven Architecture**: Loose coupling between components
- **Publisher-Subscriber**: Redis Pub/Sub for distributed events
- **Repository Pattern**: Abstraction over data access layer

### SOLID Principles
- **Single Responsibility**: Each module handles one concern
- **Dependency Inversion**: Dependencies injected via configuration

### Scalability Considerations
- **Stateless Design**: Servers hold no session state
- **Horizontal Scaling**: Add more instances behind a load balancer
- **Distributed Messaging**: Redis enables cross-instance communication

---

## 📈 Roadmap

### Phase 1: Core Functionality ✅
- [x] WebSocket connection management
- [x] Basic document editing
- [x] Redis Pub/Sub integration
- [x] PostgreSQL persistence

### Phase 2: Advanced Features 🚧
- [ ] Operational Transformation (OT) or CRDT for conflict resolution
- [ ] Document versioning and history
- [ ] User authentication & authorization (JWT)
- [ ] Rate limiting and abuse prevention

### Phase 3: Production Readiness 📋
- [ ] Comprehensive test coverage (unit + integration)
- [ ] Observability (Prometheus metrics, structured logging)
- [ ] CI/CD pipeline (GitHub Actions)
- [ ] Kubernetes deployment manifests
- [ ] Performance benchmarking

---

## 🧪 Testing

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run integration tests
npm run test:integration
```

---

## 🚀 Deployment

### Manual Deployment

1. Build the TypeScript code:
```bash
npm run build
```

2. Start the production server:
```bash
npm start
```

### Docker Deployment

```bash
docker build -t realtime-collab .
docker run -p 4000:4000 --env-file .env realtime-collab
```

### Kubernetes (Coming Soon)
Deployment manifests for Kubernetes will be available in the `/k8s` directory.

---

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 🎯 Why This Project?

This repository showcases the technical skills required for modern backend engineering roles at product-based companies:

- **Real-Time Systems**: Low-latency WebSocket communication
- **Distributed Systems**: Multi-instance coordination via message queues
- **Scalability Design**: Horizontal scaling patterns
- **Clean Architecture**: Maintainable, testable code structure
- **Production Mindset**: Health checks, observability, fault tolerance

---

## 👨‍💻 Author

**Tarun Addala**

- GitHub: [@tarunaddala](https://github.com/tarunaddala)
- LinkedIn: [Tarun Addala](https://linkedin.com/in/tarunaddala)

---

<div align="center">

**⭐ If you find this project useful, please consider giving it a star!**

Made with ❤️ by Tarun Addala

</div>
