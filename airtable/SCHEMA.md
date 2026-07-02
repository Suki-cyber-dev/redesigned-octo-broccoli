# Airtable base setup

Create a base and a table (default table name: **`Links`** — override with the
`AIRTABLE_TABLE` env var if you prefer another name).

## Fields

| Field name | Type            | Notes                                     |
| ---------- | --------------- | ----------------------------------------- |
| `Title`    | Single line text | Human-readable name for the torrent      |
| `Magnet`   | Long text        | The `magnet:?xt=urn:btih:...` URI         |
| `Created`  | Created time     | Auto-managed by Airtable; used for sort   |
| `Id`       | Autonumber       | Optional. Enables the app's "Sort by Id" button. |

If you skip the `Created` field the API still works — the proxy retries
without a sort and Airtable orders by internal record order.

## Personal Access Token

Create a PAT at <https://airtable.com/create/tokens> with:

- **Scopes:** `data.records:read`, `data.records:write`
- **Access:** the base you just created

Copy the token — you'll paste it into Cloudflare as `AIRTABLE_TOKEN`.

## Base ID

Open <https://airtable.com/api>, pick your base, and copy the ID that
starts with `app…`. That's `AIRTABLE_BASE_ID`.
