# API Reference — Phase 1 + Phase 2 + Phase 4/5

Base URL: `http://localhost:5000/api`. All responses are `{ success: true, data, meta? }` or
`{ success: false, error: { message, details? } }`. List endpoints take `page`, `limit`, `search`, `sort` and return
`meta: { page, limit, total, totalPages }`. Every route below except `/health` and `/auth/register|login` requires
the session cookie (log in first).

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/register` | Only works once, before any account exists. 403 after that. |
| POST | `/auth/login` | Sets the httpOnly session cookie. |
| POST | `/auth/logout` | Clears the cookie. |
| GET | `/auth/me` | Current user. |

## Profile / Settings
| Method | Path | Notes |
|---|---|---|
| GET/PUT | `/profile` | Candidate profile + search preferences. |
| GET/PUT | `/settings` | Same document as `/profile` — kept as a separate path for the Settings UI. |

## Dashboard
| Method | Path | Notes |
|---|---|---|
| GET | `/dashboard/summary` | `?from=&to=` optional. All numbers computed live from the DB — never fabricated. |
| GET | `/dashboard/activity` | `?limit=` recent `ActivityLog` entries. |
| GET | `/dashboard/upcoming` | Upcoming interviews, due follow-ups, upcoming reminders (next 14 days). |

## Companies
| Method | Path | Notes |
|---|---|---|
| GET | `/companies` | `?search=&includeArchived=true` |
| POST | `/companies` | 409 + existing record if the name already exists, unless `force: true`. |
| GET | `/companies/:id` | Includes its jobs, recruiters, applications, interviews. |
| PUT | `/companies/:id` | |
| POST | `/companies/:id/archive` | Soft delete. |

## Jobs
| Method | Path | Notes |
|---|---|---|
| GET | `/jobs` | Filters: `companyId, workMode, source, jobStatus, jobState, location, minMatchScore, maxMatchScore, discoveredFrom, discoveredTo, includeArchived`. |
| POST | `/jobs` | `companyId` or `companyName` (auto-creates the company). 409 + existing job on a duplicate URL/title, unless `force: true`. |
| GET | `/jobs/:id` | Includes its linked application (if any) and recruiters at that company. |
| PUT | `/jobs/:id` | |
| PATCH | `/jobs/:id/status` | `{ jobState }` and/or `{ jobStatus }` — covers Save/Not relevant/Mark expired. |
| POST | `/jobs/:id/archive` | Soft delete. |

## Recruiters
| Method | Path | Notes |
|---|---|---|
| GET | `/recruiters` | `?companyId=&search=` |
| POST | `/recruiters` | `verificationStatus: "verified"` requires a `sourceUrl` or `notes` — 400 otherwise. |
| GET | `/recruiters/:id` | Includes linked applications and email history. |
| PUT | `/recruiters/:id` | Same verification-evidence rule. |

## Applications
| Method | Path | Notes |
|---|---|---|
| GET | `/applications` | Filters: `status, companyId, jobId, followUpDue=true, includeArchived`. |
| POST | `/applications` | `{ jobId, ... }`. 409 + existing application for the same job, unless `force: true` (records it as a new, explicit attempt). |
| GET | `/applications/:id` | Full detail: job, company, recruiters, resume, emails, interviews, reminders. |
| PUT | `/applications/:id` | Notes, resumeId, recruiterIds, applicationUrl, nextFollowUpAt, etc. |
| PATCH | `/applications/:id/status` | `{ status, note }`. Auto-pauses follow-ups when the new status is one that must stop them. |
| POST | `/applications/:id/follow-ups` | `{ outcome: "sent"|"failed", failureReason? }`. Manual-record path. **409 past 2 attempts — enforced here, not just in the UI.** |
| POST | `/applications/:id/follow-ups/send-email` | `{ to, subject, body, recruiterId? }`. Composes+actually sends (or manually records if Gmail isn't connected) and applies the attempt against the cap in one call. Cap is checked **before** calling Gmail. |
| POST | `/applications/:id/pause-follow-ups` | `{ paused: true|false, reason? }`. |
| POST | `/applications/:id/archive` | Soft delete. |
| GET | `/applications/:id/emails` | |

## Emails
| Method | Path | Notes |
|---|---|---|
| GET | `/emails` | Search across everything: `applicationId, recruiterId, direction, status, emailType, subject`. |
| GET | `/emails/unmatched` | Synced messages that couldn't be confidently tied to an application - never guessed. |
| POST | `/emails/drafts` | Creates a `status: "draft"` record. |
| POST | `/emails/send` | **Actually sends through Gmail when connected**; otherwise records that you sent it yourself (Phase 1 behavior, nothing delivered). 400 with no `to`. 409 on a second `emailType: "application"` record for the same application unless `force: true`. A Gmail API failure still returns 200 with `status: "failed"` and a `failureReason` - never silently marked "sent". |
| POST | `/emails/received` | Logs a recruiter reply (manual, or from sync). **Pauses follow-ups** and bumps status toward `Recruiter Replied` (forward progress only, never regresses a further-along/terminal status). |
| POST | `/emails/ai-draft` | `{ applicationId, kind }`. Drafts a subject/body from verified profile/job/company/recruiter data only - **501** if `AI_PROVIDER`/`AI_API_KEY` aren't configured. Nothing is saved; review-before-send. |
| POST | `/emails/:id/link` | `{ applicationId }`. Manually links an unmatched email. |
| POST | `/emails/:id/mark-failed` | Marks a draft/sent record `failed` — never silently becomes `sent`. |

## Interviews & questions
| Method | Path | Notes |
|---|---|---|
| GET | `/interviews` | `?applicationId=&companyId=&status=&upcoming=true` |
| POST | `/interviews` | `{ applicationId, interviewDate, ... }`. Bumps the application to `Interview Scheduled` (if not already further along) and pauses follow-ups. |
| GET | `/interviews/:id` | Includes its question bank. |
| PUT | `/interviews/:id` | Status, outcome, feedback, etc. |
| POST | `/interviews/:id/questions` | `{ question, originalAnswer, ... }`. |
| PUT | `/interview-questions/:id` | Add `improvedAnswer`/`evaluation` — never overwrites `originalAnswer`. |

## Reminders
| Method | Path | Notes |
|---|---|---|
| GET | `/reminders` | `?status=&relatedType=&overdue=true&upcoming=true` |
| POST | `/reminders` | 409 if a pending reminder already exists for the same `relatedType`+`relatedId`+title. |
| PUT | `/reminders/:id` | |
| PATCH | `/reminders/:id/status` | `{ status, snoozeUntil? }`. |

## Resumes
| Method | Path | Notes |
|---|---|---|
| GET | `/resumes` | |
| POST | `/resumes` | `multipart/form-data`: `file` (PDF/DOCX, ≤10MB), `name`, `isPrimary`. Text is extracted automatically (best-effort - a parsing failure never blocks the upload itself, it just leaves `extractedText` empty). |
| PUT | `/resumes/:id` | Rename, change skills, set primary (unsets any other primary). |
| GET | `/resumes/:id/file` | Streams the file — never public/static. |
| POST | `/resumes/:id/analyze` | **501** — AI resume analysis is a standalone feature; use Quick Apply below instead. |

## Integrations
| Method | Path | Notes |
|---|---|---|
| GET | `/integrations` | `{ gmail: { connectionStatus, accountEmail, lastSyncAt, lastError, scopes }, googleOAuthConfigured }`. Never pretends. |
| GET | `/integrations/gmail/connect` | Redirects to Google's consent screen. **501** if `GOOGLE_CLIENT_ID`/`SECRET`/`REDIRECT_URI` aren't configured. |
| GET | `/integrations/gmail/callback` | OAuth redirect target. Validates a CSRF state nonce, exchanges the code, stores tokens **encrypted** (AES-256-GCM), then redirects back to `/settings?gmail=connected|denied|error`. |
| POST | `/integrations/gmail/disconnect` | Best-effort revokes the token at Google, then clears local credentials. Safe no-op if nothing was connected. |
| POST | `/integrations/gmail/sync` | Runs one sync pass now. 400 if Gmail isn't connected. Returns `{ fetched, created, matched, unmatched, skippedDuplicates }`. Only looks at messages in threads already tracked or from/to a known recruiter address - never imports unrelated mail. |

## Discovery (Phase 4/5 - automated job search & auto-apply)
| Method | Path | Notes |
|---|---|---|
| GET | `/discovery/config` | `{ jobProviderConfigured, aiConfigured }`. Never pretends either is set up. |
| POST | `/discovery/run-now` | Runs one discovery+auto-apply cycle synchronously. **501** if `ADZUNA_APP_ID`/`APP_KEY` aren't configured. Returns the created `DiscoveryRun` with full counts. |
| GET | `/discovery/runs` | Paginated history of every cycle (scheduled or manual), with per-run counts: fetched, new, duplicates, matched, applied, blockedNoEmail, skippedLowMatch, skippedCapReached, failed. |
| GET | `/discovery/jobs` | Paginated list of AI-discovered jobs (`?autoApplyStatus=` filter). Each job carries `matchScore`, `hrEmail`/`hrEmailSource`, `autoApplyStatus`, `autoApplyReason`. |

Auto-apply safety gates, all enforced server-side (see `services/autoApplyService.js`): a job is only ever sent to if
`automation.enabled` is on (Settings, off by default), its match score clears `automation.matchScoreThreshold`, a
genuine HR email was found (never guessed), it isn't a duplicate of an existing application, and the day's
`automation.dailySendCap` hasn't been reached - in that order, cheapest/safest checks first.

## Quick Apply (Phase 3 - AI resume tailoring for a job you found yourself)
| Method | Path | Notes |
|---|---|---|
| POST | `/quick-apply` | `{ jobTitle, companyName, jobDescription, jobUrl?, hrEmail, resumeId?, force? }`. Tailors the candidate's real, already-uploaded resume (text extracted on upload) to this job - never inventing a skill or achievement not already in it - drafts a personalized application email, and sends both through the connected Gmail account. Every precondition is checked before any record is created: profile must exist (400), a resume with extracted text must exist (400), AI must be configured (**501**), and Gmail must be connected if sending (400 - an attachment can only ever be a real send, never a manually-recorded one). A duplicate job/application for the same company+title returns **409** with the existing record unless `force: true`. Returns `{ application, job, company, recruiter, tailoredResume, draft, emailLog }`. |

## Health
| Method | Path |
|---|---|
| GET | `/health` |
