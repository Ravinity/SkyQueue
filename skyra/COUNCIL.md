# ALLFATHER Council • advisory interface

SkyraStudio editing runs in its own local worker. Council transport, scheduling and live access are disabled. The only handoff is an explicit local file export. No agent has publication, deletion, profile mutation, shell or rendering authority.

## Export a request

    node studio.mjs council "D:\Drafts\skyrastyles\JOB_ID"

Use the actual generated job folder. The command writes council-request.json once and refuses to overwrite an existing request. Schema creator.review.v1 includes creator, job, authority, role names, one-based draft IDs, kind, duration, scene count, scan counts and boolean indicators of dialogue timing and a configured camera region. It excludes recording names, paths, frame data, transcripts, labels, viewer names, private tokens and raw feedback.

| Agent | Intended question | Current evidence limit |
| --- | --- | --- |
| Huginn | Were there enough distinct candidate moments to justify a review? | Counts alone cannot prove a joke is good. |
| Muninn | Should a cut be checked against the creator’s approved continuity preferences? | No cross-creator memory. No stored preference is implied. |
| Geri | Is any review input missing or unexpectedly sparse? | No machine or backup access. |
| Freki | Which edit or caption checks need attention? | No frames, code execution or automatic repair. |

The correct reply when evidence is missing is insufficient_evidence. A future owner-approved adapter could add per-creator evidence after consent. Never infer successful editorial review from metadata.

## Validate a response

Build a reply from the actual request using exactly these six fields. Use an existing draft number from the same job.

    {
      "schema": "creator.advice.v1",
      "creator": "skyrastyles",
      "job": "REPLACE_WITH_REQUEST_JOB",
      "agent": "Muninn",
      "draft": 1,
      "flag": "inspect_order"
    }

    node studio.mjs council "D:\Drafts\skyrastyles\JOB_ID" "D:\Private\response.json"

The validator checks schema, creator, job, draft, named role and flag. It rejects unknown keys. Allowed flags are inspect_context, inspect_order, inspect_audio, inspect_crop, inspect_captions, no_issue and insufficient_evidence. The local note has a unique filename and does not modify the render or mark anything approved. Treat it as unauthenticated. Nothing reads or executes the advice automatically.

## Before connecting live agents

1. Authenticate the selected Council endpoint, bind the creator and verify the responding role. The offline validator does not establish identity.
2. Give Skyra an explicit opt-in and revocation path. Send only the export, never the draft folder. Accept only SkyraStyles jobs.
3. Deduplicate by creator, job, agent and draft. Bound timeouts and retry only delivery failures. Leave local review available when the Council is busy.
4. Present conflicting advice alongside the creator’s own decision. The creator has final say. A project preference is saved only through an explicit profile edit.
5. Verify isolation, replay handling, failed reconnects, deletion and independent revocation before enabling any persistent store. Publication requires a separate design and approval.
