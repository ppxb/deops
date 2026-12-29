# Deops 数据模型（ERD）

首版只建支撑内网登录、项目隔离、主机监控和内部工单的关系。下图是逻辑模型，不是 SQL 迁移。项目是业务根；用户可参加多个项目，不能经由用户关系反查无权访问的项目。

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : signs_in
    USERS ||--o{ PROJECT_MEMBERS : joins
    PROJECTS ||--|{ PROJECT_MEMBERS : includes
    PROJECTS ||--o{ SERVERS : owns
    PROJECTS ||--o{ TICKETS : owns
    SERVERS o|--o{ TICKETS : concerns
    USERS ||--o{ TICKETS : creates
    USERS o|--o{ TICKETS : handles
    TICKETS ||--|{ TICKET_EVENTS : records
    USERS ||--o{ TICKET_EVENTS : writes
    PROJECTS o|--o{ AUDIT_EVENTS : scopes
```

## PostgreSQL 表

| 表 | 关键字段（省略通用时间戳） | 约束与用途 |
| --- | --- | --- |
| `users` | `id, login, display_name, password_hash, is_admin, disabled_at` | 登录名唯一，停用账号不抹去历史署名 |
| `sessions` | `id, user_id, token_hash, expires_at` | 只存会话摘要；退出、停用后失效 |
| `projects` | `id, name` | 创建时在同一事务写入首位维护者 |
| `project_members` | `project_id, user_id, role` | 两个 ID 组成主键；`viewer` 或 `maintainer` |
| `servers` | `id, project_id, name, address, location, enabled, revision, revision_started_at` | 项目内名称唯一；启用中的规范化目标地址唯一；位置可空 |
| `tickets` | `id, project_id, server_id, title, description, status, created_by, assignee_id, observation` | 服务器、负责人、观测快照可空；保存当下状态 |
| `ticket_events` | `id, ticket_id, actor_id, kind, body, created_at` | 追加创建、指派、接手、备注、关闭及重开记录，按时间和 ID 排序 |
| `audit_events` | `id, project_id, actor_id, action, target, result, created_at` | 操作审计；仅全局管理或无法识别身份时允许对应 ID 为空；不复制工单正文 |

## 不能只靠页面保证的约束

1. **项目一致。** `servers` 保留唯一组合 `(project_id, id)`，工单用 `(project_id, server_id)` 复合外键引用它。服务器没有“换项目”操作。详情、分页、计数和工单记录都从授权项目查询，记录经所属工单校验。
2. **成员有效。** 负责人必须是当前项目启用的维护者。移除、降级或停用前先转交未关闭工单，且不得失去最后一名有效维护者。成员调整和相关指派在事务中按项目串行校验。历史作者引用用户而非可移除的成员关系。
3. **状态变化可追溯。** `open → in_progress → closed → open`。按预期旧状态做条件更新，冲突提示刷新。同一事务更新工单、追加事件和成功审计。关闭必须有结论，重开必须有原因并清空当前负责人，旧结论保留在事件中。
4. **历史不依赖实时数据。** `observation` 仅用于开单时的小型结构化快照，例如指标、挂载点、数值、单位、UTC 采样时间。工单不保存图表序列。停用服务器不级联删除历史；所有时间用 `timestamptz`，接口输出 UTC。

起始索引只覆盖主要列表：成员按用户查项目、工单按项目与状态查最近更新、事件按工单和时间查时间线。其他索引依据真实查询计划补充。

## 业务库之外

VictoriaMetrics 的项目与服务器标识来自数据库，不使用名称或 IP 作为关联键。`revision` 仅在采集端点变化时更新。当前采集状态由查询得出，不写入业务表，不为每台服务器单独建指标表。

外部回执、公开反馈、设备通道、告警、发布和审批均未建模。启用外部提交时须先调整创建者约束和公开反馈存储，不以共享账号伪装外部提交人。
