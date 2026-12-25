# Data flow and trust boundaries

```mermaid
flowchart LR
  subgraph User["User side (untrusted device)"]
    U[User]
    W[Wallet]
    B[Browser: web app]
  end
  subgraph Ours["Our infrastructure (trust boundary A)"]
    API[API and read model]
    AL[Alerts service]
    K[Keeper service]
    KMS[(Key management service)]
    DB[(Config and audit log)]
  end
  subgraph Net["Stellar network (trust boundary B)"]
    RPC1[RPC provider 1]
    RPC2[RPC provider 2]
    P1[Lending protocol A contracts]
    P2[Lending protocol B contracts]
    OR[Price oracles]
  end
  subgraph Ch["Delivery channels (trust boundary C)"]
    TG[Telegram]
    EM[Email]
    WH[User webhook]
  end

  U --> B
  B -->|read position| API
  B -->|sign rescue tx| W
  W -->|submit| RPC1
  API --> RPC1
  API --> RPC2
  RPC1 --> P1
  RPC1 --> P2
  RPC2 --> P1
  P1 --> OR
  AL --> API
  AL --> TG
  AL --> EM
  AL --> WH
  K --> API
  K -->|sign request| KMS
  K -->|submit repay| RPC1
  K --> DB
  API --> DB
```

## Data entities

| Entity                                                    | Where                      | Sensitivity |
| --------------------------------------------------------- | -------------------------- | ----------- |
| Public address and its on-chain position                  | Everywhere                 | Public      |
| Threshold and cap settings                                | DB                         | Low         |
| Alert contact (chat id, email, webhook URL)               | DB, encrypted              | Personal    |
| Reserve signing key                                       | KMS only                   | Critical    |
| Audit log of keeper actions                               | DB, exportable by the user | Low         |
| Risk acceptance record (timestamp, address, text version) | DB                         | Medium      |

## Trust boundaries

- **A:** our infrastructure. Keys never leave the KMS. Services authenticate to each other.
- **B:** the Stellar network. We trust finality, not prices or RPC answers (ADR 0005).
- **C:** delivery channels. We assume they can fail, delay or leak, and send no secrets through them.

Layers 1 and 2 involve no key of ours. Only the keeper path (layer 3) touches the KMS.
