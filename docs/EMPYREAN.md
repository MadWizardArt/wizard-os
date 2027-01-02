# The Empyrean

The Empyrean replaces the primary Museum screen at `/empyrean`; old `/museum` bookmarks redirect there. It preserves the existing central figure and nine portraits, and links to the Museum's historical archive. Identity, retrospective, and bounded Council consultation remain reachable through the archive. Discovery is no longer presented in the main UI.

## Knowledge workflow (no custom MCP)

1. Ask Novy to prepare a knowledge import from an authorized conversation or other reference.
2. Open Wizard OS with the existing Artist password/session, go to the Empyrean, select **Import knowledge**, and paste the prepared JSON. A browser agent can perform the same action in an authorized session as the Artist directs.
3. Review the titles and number of sources, then select **Import entries**. The result shows new versus existing entries and any unresolved relationships.
4. Entries appear in the Encyclopedia and Atlas; use search/filters to locate them, and select a related entry to follow a connection.

Single-entry JSON or an object with an `entries` array (1–20 entries, under 256 KB) is accepted. Each entry requires a title, content, and at least one explicit source. The UI includes a generic example. **Do not submit credentials, entire unfiltered chat exports, sensitive third-party details, or private data unrelated to the intended archive.** No automatic chat access, background ingestion, model requests, or new API secrets are required.

```json
{
  "entries": [
    {
      "title": "Example color study",
      "kind": "study",
      "content": "A concise synthesis of the conversation.",
      "tags": ["painting", "color theory"],
      "museIds": ["aurelia"],
      "sources": [
        {"label": "Studio discussion", "date": "2027-01-02"}
      ],
      "related": [
        {"title": "Example light study", "reason": "Both examine reflected light."}
      ]
    }
  ]
}
```

Kinds: concept, conversation, reference, principle, artwork, study. Dates are optional ISO calendar dates; URLs are optional HTTP(S) links. Muse IDs are optional and act as filters. Tags are normalized and deduplicated. Explicit relations can target an exact existing title or an entry ID. Ambiguous or missing titles generate a warning; they are not invented as placeholder entries. Shared tags are rendered as inferred connections, distinguished from supplied relationships.

Identical title/content/kind imports converge on one entry, with source deduplication. Revised content is stored as a distinct entry; **Create revision** pre-fills an import with a connection to the earlier entry. An archived entry remains stored, can be restored in the Encyclopedia's Archived view, and is not silently reactivated on import.

## Security and persistence

Three dedicated Prisma models keep the knowledge independent of Projects, operational records, and legacy Muse working states. New records are authenticated with the existing Artist session and same-origin boundary; storage is private and responses are non-cacheable. No knowledge is seeded into the public code repository. The existing deployment migration guard applies the additive migration in production only. Test migrations only against isolated databases, never the live branch from an agent connector.

The Atlas shows up to nine stars per view and opens a selected entry's explicit neighbors. The Encyclopedia searches/paginates the full archive. Ambient phase follows the browser's local clock without external services. Legacy Museum data stays intact.
