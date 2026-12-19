# AdvocateCaseHub — Cloud Firestore Schema

All collections enforce multi-tenant isolation via `request.auth.uid` in `firestore.rules`.

## Collections & Subcollections

| Collection | Doc ID | Owner Field(s) | Purpose |
|---|---|---|---|
| `users` | `auth.uid` | `id` / `uid` | Advocate account profile & preferences |
| `lawyerProfiles` | `auth.uid` | `userId` | Chambers directory profile |
| `cases` | Auto ID | `userId`, `createdBy` | Legal proceedings, court, judge, hearing date/time, `clientId`, `cnrNumber` |
| `cases/{caseId}/diary` | Auto ID | `userId` | Chronological hearing business & adjournment history |
| `clients` | Auto ID | `userId`, `createdBy` | Client directory (`Active`, `Lead`, `Inactive`, tags) |
| `events` / `calendarEvents` | Auto ID | `userId`, `createdBy` | Hearings, meetings, and deadlines |
| `hearing_tasks` / `checklistTasks` | Auto ID | `userId`, `createdBy` | Pre-hearing readiness checklist items |
| `documents` / `caseDocuments` | Auto ID | `userId`, `uploadedByUserId`, `createdBy` | Case-linked file metadata & verification status (`storagePath` in Firebase Storage) |
| `cause_listings` / `causeListings` | Auto ID | `userId`, `createdBy` | Daily court cause-list matches |
| `fees` / `fee_invoices` | Auto ID | `userId`, `createdBy` | Fee invoices, `totalAmount`, `paidAmount`, `status` (`paid` \| `partial` \| `pending` \| `overdue`), `receiptNumber` |
| `legal_drafts` | Auto ID | `userId`, `createdBy` | Editable legal drafts (`Interlocutory Application`, `Affidavit`, `Notice`, `Petition`, `Written Statement`, `Application`, `Other`) |
| `notifications` | Auto ID | `userId`, `recipientId` | In-app alerts & WhatsApp notifications |
| `caseActivities` / `activities` | Auto ID | `userId`, `actorUid` | Immutable audit trail (update/delete denied) |
| `whatsappMessages` | `wamid` | `userId` | Outgoing Meta WhatsApp Cloud API messages & delivery status history |
| `whatsappInbox` | `msg.id` | `lawyerId` | Incoming client WhatsApp messages (server-write only) |
| `whatsappConversations` | Phone key | `lawyerId` | Thread summary & unread count |

## Legacy Alias Note
`calendarEvents`, `checklistTasks`, `caseDocuments`, `causeListings`, `activities`, and `fee_invoices` exist as rules aliases for backward compatibility with web/legacy clients; mobile services standardize on `cases`, `clients`, `events`, `hearing_tasks`, `documents`, `cause_listings`, `fees`, `legal_drafts`, `notifications`, and `caseActivities`.
