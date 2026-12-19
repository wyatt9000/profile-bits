## 1. Provider transport

- [x] 1.1 Pin configurable provider connections to validated DNS answers.
- [x] 1.2 Apply bounded response reads and request deadlines to the four fixed-origin clients.
- [x] 1.3 Verify with injected DNS, transport and response streams.
- [x] 1.4 Verify shared transport deadlines, cancellation, and abandoned response disposal.
- [x] 1.5 Verify credential isolation for shared GitHub and WakaTime caches.
- [x] 1.6 Verify queued GitHub cancellation without starting network work or breaking serialization.
- [x] 1.7 Verify independent cancellation for shared REST and GraphQL waiters, retry admission by live budgets, and credential isolation at the request boundaries.
- [x] 1.8 Verify that an injected transport's late response is disposed of after the caller has canceled.
