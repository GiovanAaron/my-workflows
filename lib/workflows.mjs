export const workflows = [
{
 slug:'background-processing', title:'Background processing', short:'Accept the request. Let a worker do the work.', category:'Architecture', icon:'layers', color:'orange', time:'6 min', tags:['queues','Celery','retries','idempotency','FastAPI','Flask'], example:'Pokémon Pokédex import', question:'Does this work need to survive the HTTP request?', answer:'Use a durable worker when a job is slow, retryable or needs to survive an API restart. Keep a tiny, predictable operation synchronous.', flow:['Validate request','Persist job','Dispatch','Process safely','Expose status'],
 intro:'A repeatable pattern for importing files, fetching large datasets and running jobs without keeping the caller waiting.',
 steps:[['Define the contract','Accept a source reference or uploaded file. Validate permissions and request shape before returning 202 Accepted with a job ID and status URL. Keep the file in shared storage, not an API container’s temporary filesystem.'],['Make dispatch recoverable','Persist a pending job. Saving a job and sending a queue message are separate operations: use an outbox or a reconciler if jobs must not fall through that gap. Pass identifiers to workers rather than large payloads.'],['Make processing repeatable','Give each Pokémon record a stable source ID and enforce uniqueness in the database. Commit deliberate batches and record progress. Re-running a batch must preserve the correct result; corrected records may need version-aware updates.'],['Set retry boundaries','Retry timeouts and transient failures with bounded exponential backoff and jitter. Reject or report malformed rows. Decide whether partial success is allowed and expose rejected rows separately.'],['Observe and recover','Track attempts, timestamps and errors against the job ID. Decide how stuck jobs are recovered. Acknowledgement and worker-loss behaviour depend on queue configuration; a queue alone does not guarantee exactly-once effects.']],
 decisions:[['Small and predictable','Run it in the request; avoid unnecessary infrastructure.'],['Slow I/O within a request','Use async-compatible clients with bounded concurrency.'],['Must outlive a request','Use a durable queue and a separate worker process.']],
 recipes:[{label:'Worker pattern',language:'Python · Celery',note:'Illustrative integration pattern. repository, queue configuration and fetch_records belong to your application; acknowledgement and worker-loss policies need explicit configuration.',code:`from celery import Celery
import httpx

celery = Celery("jobs")
# Load broker configuration from the environment.

@celery.task(bind=True, max_retries=3)
def import_pokedex(self, job_id):
    job = repository.get_job(job_id)
    try:
        # Apply explicit HTTP timeouts inside fetch_records.
        records = fetch_records(job.source)
        with repository.transaction():
            repository.upsert_by_source_id(records)
            repository.mark_completed(job_id)
    except (httpx.TimeoutException, httpx.NetworkError) as exc:
        if self.request.retries >= self.max_retries:
            repository.mark_failed(job_id, "Source unavailable")
            raise
        repository.mark_retrying(job_id)
        delay = min(2 ** self.request.retries, 60)
        raise self.retry(exc=exc, countdown=delay)
    except Exception:
        repository.mark_failed(job_id, "Import failed")
        raise`},{label:'API contract',language:'HTTP',note:'The job status endpoint also needs ownership checks. A successful poll can return HTTP 200 even when the job itself failed.',code:`POST /imports
{"source_key": "uploads/pokedex.csv"}

HTTP/1.1 202 Accepted
Location: /imports/job_42
{"job_id": "job_42", "status": "pending"}

GET /imports/job_42
{"status": "completed_with_errors",
 "processed": 2, "rejected": 1}`}],
 pitfalls:[['The worker runs twice','A retry is not a new business event. Protect effects using database uniqueness and transactions; in-memory flags cannot coordinate multiple workers.'],['The API restarts','In-process tasks may disappear. FastAPI BackgroundTasks is useful for small post-response work but is not a durable external queue.'],['Flask async becomes a job runner','An async view still occupies a WSGI worker. Detached asyncio tasks in ordinary Flask views are not a durable background-work mechanism.']],
 checklist:['Request validation and job ownership are checked','A duplicate delivery leaves data correct','Timeouts and retry limits are explicit','A crash after a committed batch is tested','Job status and terminal errors are visible'],
 sources:[['Celery task behaviour','https://docs.celeryq.dev/en/stable/userguide/tasks.html'],['FastAPI background tasks','https://fastapi.tiangolo.com/tutorial/background-tasks/'],['Flask async behaviour','https://flask.palletsprojects.com/en/stable/async-await/']]
},
{
 slug:'combining-data',title:'Combining data sources',short:'Fetch independently. Join deliberately.',category:'Data',icon:'merge',color:'blue',time:'5 min',tags:['HTTPX','asyncio','joins','timeouts','APIs'],example:'Naruto mission board',question:'Are the sources independent, and what joins them?',answer:'Overlap independent I/O, normalise each response, then combine on stable IDs. Decide how to handle missing sources before returning partial data.',flow:['Map contracts','Fetch with limits','Normalise','Join by ID','Report freshness'],intro:'A workflow for building one useful response from multiple APIs without hiding missing or stale data.',
 steps:[['Write down each source contract','For a fictional mission board, one endpoint returns ninjas and another returns assignments. Specify the joining key, expected cardinality, required fields, timezones and freshness expectations. Names are display labels, not safe keys.'],['Fetch independent sources concurrently','Reuse an HTTP client, set timeouts and limit concurrency. Only overlap requests that do not depend on one another. Respect provider rate limits and avoid retry storms.'],['Validate and normalise','Turn provider-specific payloads into a consistent internal representation. Preserve provenance and distinguish a missing field from a legitimate zero. Reject unexpected shapes instead of silently producing misleading output.'],['Choose failure behaviour','If assignments are optional, return roster data with a clear source error or freshness marker. If both sources are essential, fail the operation. Do not turn a provider failure into an apparently empty dataset.'],['Check join cardinality','A one-to-many join naturally expands rows. Verify counts and unmatched IDs. If you only need assignment totals, aggregate first and then join, rather than duplicating a ninja once per mission.']],
 decisions:[['Independent network requests','Concurrent async I/O can reduce waiting.'],['Dependent requests','Fetch the prerequisite before the dependent call.'],['Tabular joins and cleaning','Use the dedicated Pandas workflow.']],
 recipes:[{label:'Concurrent fetch',language:'Python · HTTPX',note:'Self-contained helper with illustrative API paths. gather propagates a failure here; partial responses require an explicit policy.',code:`import asyncio
import httpx

async def get_mission_board(base_url: str):
    async with httpx.AsyncClient(
        base_url=base_url, timeout=5.0
    ) as client:
        async def fetch(path):
            response = await client.get(path)
            response.raise_for_status()
            return response.json()

        ninjas, assignments = await asyncio.gather(
            fetch("/ninjas"), fetch("/assignments")
        )

    counts = {}
    for mission in assignments:
        key = mission["ninja_id"]
        counts[key] = counts.get(key, 0) + 1

    return [
        {**ninja, "mission_count": counts.get(ninja["id"], 0)}
        for ninja in ninjas
    ]`},{label:'Bound concurrency',language:'Python · asyncio',note:'Apply around each request when fetching many pages. Choose the limit from provider quotas and capacity, not a magic universal value.',code:`limit = asyncio.Semaphore(5)

async def fetch_page(client, url):
    async with limit:
        response = await client.get(url, timeout=5.0)
        response.raise_for_status()
        return response.json()`}],
 pitfalls:[['Joining on names','Names can change or collide. Use a stable identifier and preserve source mappings.'],['Missing means zero','An unavailable mission service does not mean a ninja has no missions. Keep source errors distinct from empty data.'],['Unlimited concurrency','Thousands of simultaneous calls can exhaust sockets or breach rate limits. Bound work and apply backpressure.']],checklist:['Join keys and cardinality are documented','Each provider has a timeout','Concurrency is bounded','Partial-failure behaviour is explicit','Missing and duplicate keys are covered by tests'],sources:[['HTTPX async client','https://www.python-httpx.org/async/'],['asyncio concurrency primitives','https://docs.python.org/3/library/asyncio-sync.html']]
},
{
 slug:'pandas-workflows',title:'Pandas workflows',short:'Inspect, clean, merge, aggregate, verify.',category:'Data',icon:'table',color:'green',time:'7 min',tags:['Pandas','CSV','groupby','merge','missing values'],example:'Pokémon training ledger',question:'What does one row mean, before and after this transformation?',answer:'State the grain of each table, validate key uniqueness, and check totals after every join. A plausible-looking DataFrame can still be wrong.',flow:['Inspect','Clean types','Check keys','Merge','Aggregate & verify'],intro:'Practical recipes for tabular data, with explicit assumptions about duplicates, nulls and row counts.',
 steps:[['Inspect before transforming','Check shape, dtypes, a sample, null counts and key uniqueness. For the training ledger, each training row is one session; the lookup table has one row per Pokémon. Keep raw input separate from cleaned data.'],['Clean with an explicit policy','Normalise column names, trim text and parse numeric and datetime fields. Coercing invalid values produces nulls; count and report them rather than silently dropping them.'],['Validate identifiers','Decide which duplicates are errors and which are repeated observations. Remove rows only when you can define the business key. Quarantine null join keys so they cannot match each other unexpectedly.'],['Merge with safeguards','Use a left join to retain all valid sessions, validate many-to-one cardinality and enable the merge indicator. Review unmatched IDs. A duplicate lookup key can multiply rows and inflate sums.'],['Aggregate and reconcile','Group at the intended grain and specify how nulls behave. Verify row counts and control totals. Use vectorised operations when suitable; for data exceeding memory, consider chunking, SQL or an engine designed for larger datasets.']],
 decisions:[['Stack equivalent tables','concat appends observations; check duplicate business keys.'],['Enrich rows with a lookup','merge joins on keys; validate the relationship.'],['Summarise observations','groupby / agg changes the grain of the result.']],
 recipes:[{label:'Clean & merge',language:'Python · Pandas',note:'Runnable miniature dataset. A missing or non-numeric XP value is rejected; unknown Pokémon IDs are reported for investigation.',code:`import pandas as pd

pokemon = pd.DataFrame([
    {"pokemon_id": 25, "name": "Pikachu"},
    {"pokemon_id": 1, "name": "Bulbasaur"},
])
sessions = pd.DataFrame([
    {"pokemon_id": 25, "xp": "10"},
    {"pokemon_id": 25, "xp": "20"},
    {"pokemon_id": 1, "xp": "15"},
    {"pokemon_id": 1, "xp": "unknown"},
])
sessions["xp"] = pd.to_numeric(sessions["xp"], errors="coerce")
invalid = sessions["pokemon_id"].isna() | sessions["xp"].isna()
rejected = sessions.loc[invalid].copy()
clean = sessions.loc[~invalid].copy()
lookup = pokemon.dropna(subset=["pokemon_id"])
joined = clean.merge(
    lookup, on="pokemon_id", how="left",
    validate="many_to_one", indicator=True,
)
unmatched = joined.loc[joined["_merge"] == "left_only"]
assert len(joined) == len(clean)
summary = joined.groupby("pokemon_id", as_index=False).agg(
    total_xp=("xp", "sum"), sessions=("xp", "size")
)
assert summary["total_xp"].sum() == clean["xp"].sum()`},{label:'Inspection checklist',language:'Python · Pandas',note:'Run against your own DataFrame. These are diagnostics, not a universal permission to drop records.',code:`print(df.shape)
print(df.dtypes)
print(df.head())
print(df.isna().sum())
print(df["pokemon_id"].duplicated().sum())

# Parse timestamps consistently; investigate resulting NaT values.
df["observed_at"] = pd.to_datetime(
    df["observed_at"], errors="coerce", utc=True
)`}],
 pitfalls:[['Many-to-many multiplication','Two copies of Pikachu in a lookup table duplicate every matching session. validate="many_to_one" makes that error visible.'],['Null keys match','Unlike typical SQL equality joins, Pandas merge can match null keys. Filter or quarantine them deliberately.'],['Dropping data to make tests pass','Report rejected rows and reasons. Do not use dropna or drop_duplicates without a business rule.']],checklist:['The grain of each table is stated','Numeric and datetime conversions are checked','Lookup key uniqueness is enforced','Unmatched and rejected rows are reported','Row counts and control totals reconcile'],sources:[['Pandas merge guide','https://pandas.pydata.org/docs/user_guide/merging.html'],['Pandas groupby guide','https://pandas.pydata.org/docs/user_guide/groupby.html']]
},
{
 slug:'live-communication',title:'Live communication',short:'Keep clients current, even after a disconnect.',category:'Architecture',icon:'signal',color:'purple',time:'6 min',tags:['SSE','WebSockets','pub/sub','reconnect','events'],example:'Resident Evil incident feed',question:'Is the client only listening, or sending live messages too?',answer:'Use polling for simple freshness, SSE for server-to-client streams, and WebSockets when both directions need an ongoing channel. Internal pub/sub is a separate decision.',flow:['Choose transport','Define events','Apply safely','Reconnect','Resynchronise'],intro:'A workflow for notifications, live dashboards and bidirectional messages that stays correct when the network is unreliable.',
 steps:[['Start with the freshness requirement','A fictional Raccoon City incident dashboard may only need a refresh every few seconds. Use polling if it meets the requirement. For one-way updates use SSE; for interactive two-way traffic consider WebSockets.'],['Define an event envelope','Include an event ID, entity ID, type and per-entity version or defined ordering key. Keep event time separate from received time. Decide whether messages carry a complete entity or just a patch.'],['Choose a source of truth','Persist authoritative state. A broker can fan out updates to multiple server instances, but an in-memory subscriber list only reaches its own process. Ordinary Redis pub/sub does not retain messages for disconnected listeners.'],['Apply updates defensively','Deduplicate events and reject stale versions within the chosen scope. Sequence gaps need recovery if messages are patches. A complete newer snapshot can replace older state; partial patches need stricter ordering.'],['Recover the connection','Reconnect with backoff, authenticate access and recover missed state through replay or a fresh snapshot. Coordinate snapshot and subscription so updates are not lost between them. Bound buffers for slow consumers.']],
 decisions:[['Occasional refresh','Polling is often the simplest adequate choice.'],['Server pushes updates','SSE fits a one-way event stream over HTTP.'],['Interactive two-way channel','WebSockets support ongoing bidirectional messaging.']],
 recipes:[{label:'Browser subscriber',language:'JavaScript · SSE',note:'Browser example for a server you supply. last_version is scoped to one incident; event payloads are complete entity snapshots. Add cleanup in your component lifecycle.',code:`const stream = new EventSource("/incidents/rc-01/events");
let lastVersion = 0;

stream.addEventListener("incident.updated", event => {
  const incident = JSON.parse(event.data);
  if (incident.version <= lastVersion) return;
  lastVersion = incident.version;
  renderIncident(incident); // application UI function
});

stream.onerror = () => {
  showConnectionState("Reconnecting");
  // On recovery, replay supported event IDs or refresh a snapshot.
};

// Call when the view unmounts or the incident changes:
// stream.close();`},{label:'Event envelope',language:'JSON',note:'Illustrative fixture. Version 3 replaces this incident’s full state; versions from unrelated entities are not comparable.',code:`{
  "event_id": "evt_rc_003",
  "type": "incident.updated",
  "entity_id": "rc-01",
  "version": 3,
  "occurred_at": "2026-01-01T12:00:00Z",
  "status": "contained"
}`}],
 pitfalls:[['Reconnect equals recovery','A reopened connection does not itself restore messages missed while offline. Replay or refresh authoritative state.'],['One global version counter in the UI','Comparing unrelated entity versions drops valid events. Scope ordering to the entity or partition defined by the protocol.'],['Pub/sub is durable by default','Retention and delivery guarantees depend on the broker and configuration. Explicitly choose whether loss is acceptable.']],checklist:['Transport fits the freshness and direction requirements','Events have identity and ordering semantics','Duplicate and stale updates are tested','Reconnect restores missed state','Subscriptions are authenticated and cleaned up'],sources:[['MDN server-sent events','https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events'],['Redis pub/sub delivery semantics','https://redis.io/docs/latest/develop/pubsub/']]
},
{
 slug:'expensive-statistics',title:'Expensive calculations',short:'Measure first. Move only the expensive work.',category:'Performance',icon:'chart',color:'orange',time:'5 min',tags:['profiling','SQL','CPU','cache','aggregation'],example:'Game of Thrones battle ledger',question:'Is time spent waiting, computing, or moving too much data?',answer:'Measure the bottleneck before choosing async, parallel processes, caching or a better query. These solve different problems.',flow:['Define metric','Measure','Reduce work','Choose execution','Verify results'],intro:'A practical path from a slow calculation to a faster, explainable implementation.',
 steps:[['Define the result precisely','In a fictional battle ledger, calculate victories by house. State which records count, whether results can be corrected and how fresh the answer must be. Choose a representative dataset and a baseline metric.'],['Find the bottleneck','Separate database duration, network waiting, deserialisation and CPU time. Inspect query plans for slow database work and profile Python for computation. Measure under comparable conditions.'],['Reduce unnecessary work','Push suitable filters and aggregations into SQL. Avoid nested scans and N+1 queries. Read only required columns. An index must fit actual filtering and ordering; more indexes are not automatically better.'],['Choose where it runs','Use bounded async I/O for waiting, a process or worker for CPU-heavy work, and a job API for long calculations. Account for serialisation and process overhead before parallelising.'],['Cache with a freshness policy','Key results by inputs and relevant data version. Decide how corrections invalidate cached totals. Test uncached and cached behaviour, then compare outputs against a simple reference implementation.']],
 decisions:[['Database bottleneck','Inspect plans, queries, indexes and transferred rows.'],['I/O bottleneck','Overlap independent waits with concurrency limits.'],['CPU bottleneck','Improve algorithm first; consider separate processes.']],
 recipes:[{label:'Aggregate in SQL',language:'SQL · PostgreSQL',note:'Toy battle_results schema: one row is one house’s participation in a battle. The composite unique key prevents duplicated participation records.',code:`CREATE TABLE battle_results (
  battle_id TEXT NOT NULL,
  house_id TEXT NOT NULL,
  outcome TEXT NOT NULL,
  PRIMARY KEY (battle_id, house_id)
);

SELECT house_id, COUNT(*) AS victories
FROM battle_results
WHERE outcome = 'victory'
GROUP BY house_id
ORDER BY victories DESC, house_id;

-- For a representative read query in a safe environment:
EXPLAIN (ANALYZE, BUFFERS)
SELECT house_id, COUNT(*)
FROM battle_results
WHERE outcome = 'victory'
GROUP BY house_id;`},{label:'Measure honestly',language:'Python',note:'Use representative inputs. A single local duration is a diagnostic, not a production latency claim.',code:`from time import perf_counter

start = perf_counter()
actual = aggregate_battles(records)
elapsed = perf_counter() - start

assert actual == reference_aggregate(records)
print({"seconds": elapsed, "rows": len(records)})

# Compare repeated runs under equivalent conditions.
# Include cache misses, warm-up and memory consumption.`}],
 pitfalls:[['Async makes CPU work faster','Async I/O lets other work progress during waits; it does not speed up a CPU-bound calculation by itself.'],['Faster but different','Changed rounding, missing-value handling or duplicate counting can make an optimisation incorrect. Compare against a reference result.'],['A cache without invalidation','Corrected battles need corrected totals. Include a data version, invalidation event or explicit expiry policy.']],checklist:['A representative baseline is recorded','The bottleneck is identified','Results match a simple reference implementation','Cache freshness and corrections are handled','Improvement is measured under equivalent conditions'],sources:[['Python profiling','https://docs.python.org/3/library/profile.html'],['PostgreSQL EXPLAIN','https://www.postgresql.org/docs/current/using-explain.html']]
},
{
 slug:'debugging-services',title:'Debugging an existing service',short:'Reproduce. Narrow. Change one thing.',category:'Delivery',icon:'bug',color:'purple',time:'5 min',tags:['Docker','logs','HTTP','database','regression'],example:'Resident Evil inventory API',question:'What is the smallest observation that separates my hypotheses?',answer:'Follow the failing request across boundaries and collect evidence before changing code. Start from the documented setup and preserve a reproducible failure.',flow:['Reproduce','Trace boundaries','Form hypothesis','Fix narrowly','Add regression'],intro:'A calm sequence for an unfamiliar codebase, a broken container or a service returning the wrong result.',
 steps:[['Establish the baseline','Read the README, environment example and Compose file. Check the current branch and working tree. Run the documented startup and tests. Record the request, expected result, actual result and relevant logs.'],['Locate the failing boundary','For a fictional inventory API returning 500, check whether the request reaches the API, whether validation passes and whether the database can be reached. Use a request ID to connect logs without exposing secrets.'],['Inspect configuration before guessing','A database hostname inside Compose is usually the service name, not localhost. Check internal versus published ports, required environment variables, service readiness and migrations. Do not print secret values.'],['Test one hypothesis','Choose the cheapest distinguishing check. A connection-refused error suggests a different problem from a missing table. Change one thing, repeat the same request and compare evidence.'],['Close the loop','Add a regression test at the failing layer, run related checks and verify startup from the documented setup. Explain the root cause, the fix and any remaining uncertainty.']],
 decisions:[['Cannot connect','Check process, address, port, network and readiness.'],['Connects but returns 500','Inspect the exception, dependency calls and schema.'],['Returns 200 with wrong data','Inspect filters, joins, state and response mapping.']],
 recipes:[{label:'First commands',language:'Shell',note:'Use the actual service names from the project. Read logs locally and redact sensitive values before sharing them.',code:`git status --short
docker --version
docker compose version
docker compose config --services
docker compose ps
docker compose logs --tail=100 api
docker compose logs --tail=100 worker

# From your host, use the published API port:
curl -i http://localhost:8000/health

# Inspect the database schema using the project’s tools.
# Run migrations only after confirming the environment.`},{label:'Investigation note',language:'Text',note:'A short record is more useful than a list of everything you tried.',code:`Symptom: GET /inventory returns 500
Expected: 200 with current stock
Reproduction: documented seed + one GET request
Evidence: database reports "relation does not exist"
Hypothesis: schema migrations were not applied
Check: inspect migration status in this environment
Fix: apply the documented migrations
Regression: endpoint test against a migrated test database`}],
 pitfalls:[['Restarting until it works','A restart may hide timing or state bugs. Capture evidence and explain why it changed the result.'],['Localhost inside a container','It refers to that container, not another Compose service or automatically the host. Use the right network address.'],['Deleting volumes to reset','This can erase useful data and evidence. Use a dedicated test environment and explicit, documented reset steps.']],checklist:['The failure is reproducible','Expected and actual behaviour are written down','The failing boundary is identified','The fix addresses evidence rather than a guess','A regression test covers the original failure'],sources:[['Docker Compose networking','https://docs.docker.com/compose/how-tos/networking/'],['Docker Compose logs','https://docs.docker.com/reference/cli/docker/compose/logs/']]
},
{
 slug:'testing-python-apis',title:'Testing Python APIs',short:'Test behaviour across Flask, FastAPI and Django.',category:'Quality',icon:'check',color:'green',time:'8 min',tags:['pytest','Flask','FastAPI','Django','fixtures','integration'],example:'Pokémon roster endpoint',question:'What user-visible contract could break?',answer:'Test the smallest useful layer: pure logic first, then endpoint behaviour and real database constraints. Mock external boundaries, not the behaviour you need confidence in.',flow:['Define behaviour','Build fixtures','Exercise API','Test failures','Verify integration'],intro:'A framework-switchable reference for tests that check outcomes, validation and failure handling.',
 steps:[['Write the behaviour first','For POST /pokemon, a valid name returns 201 and a stable ID. Missing names fail validation. Decide duplicate and authorisation policies. Keep examples deterministic and avoid real third-party calls.'],['Separate logic from transport','Test parsing and transformation as ordinary functions. Use framework clients to check HTTP status, response shape and error behaviour without starting a live server.'],['Create isolated fixtures','Use a temporary test database or the framework’s test-database support. Seed only the records needed. Clean up state and restore dependency overrides so tests cannot influence one another.'],['Control external failures','Stub the supplier boundary to simulate a timeout or invalid payload. Check the application’s chosen response. A mocked enqueue verifies dispatch intent; it does not prove that a real worker consumes messages.'],['Test the real integration risks','Use the real database engine for engine-specific constraints or queries. Run worker and broker integration tests when delivery behaviour matters. Exercise duplicate delivery, rollback and crash recovery separately.']],
 decisions:[['Pure transformation','Unit test input → output, including edge cases.'],['HTTP contract','Use the framework client with isolated dependencies.'],['Database or broker guarantee','Run an integration test against the real component.']],
 recipes:[{label:'Flask',language:'Python · pytest',note:'Self-contained application and test in one file for reference. A real project should use an app factory, fixtures and isolated persistence.',code:`from flask import Flask, request

app = Flask(__name__)
app.config["TESTING"] = True

@app.post("/pokemon")
def create_pokemon():
    body = request.get_json(silent=True) or {}
    name = body.get("name") if isinstance(body, dict) else None
    if not isinstance(name, str) or not name.strip():
        return {"error": "name required"}, 400
    return {"id": 25, "name": name.strip()}, 201

def test_create_pokemon():
    with app.test_client() as client:
        response = client.post("/pokemon", json={"name": "Pikachu"})
        assert response.status_code == 201
        assert response.json == {"id": 25, "name": "Pikachu"}
        assert client.post("/pokemon", json={}).status_code == 400

# python -m pytest -q`},{label:'FastAPI',language:'Python · pytest',note:'Self-contained reference. The context manager runs application lifespan. For database-backed apps, override a dependency and restore overrides in fixture teardown.',code:`from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field

app = FastAPI()

class PokemonIn(BaseModel):
    name: str = Field(min_length=1)

@app.post("/pokemon", status_code=201)
def create_pokemon(body: PokemonIn):
    return {"id": 25, "name": body.name}

def test_create_pokemon():
    with TestClient(app) as client:
        response = client.post("/pokemon", json={"name": "Pikachu"})
        assert response.status_code == 201
        assert response.json() == {"id": 25, "name": "Pikachu"}
        assert client.post("/pokemon", json={}).status_code == 422

# python -m pytest -q`},{label:'Django',language:'Python · Django TestCase',note:'Place in a configured Django app with a Pokemon model and GET /pokemon/25/ route. This test uses Django’s isolated test database; it is an integration template, not a standalone file.',code:`from django.test import TestCase
from roster.models import Pokemon

class PokemonEndpointTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        Pokemon.objects.create(id=25, name="Pikachu")

    def test_get_pokemon(self):
        response = self.client.get("/pokemon/25/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(), {"id": 25, "name": "Pikachu"}
        )

    def test_unknown_pokemon(self):
        response = self.client.get("/pokemon/999/")
        self.assertEqual(response.status_code, 404)

# python manage.py test
# For CSRF-specific tests, enable enforce_csrf_checks.`}],
 pitfalls:[['Testing only status 200','Assert the response data and persisted outcome. A successful status can hide an incorrect join or a missing write.'],['Mocking the database constraint','A fake repository cannot prove a PostgreSQL unique constraint or transaction behaves correctly. Use an integration test for that guarantee.'],['A fake queue proves delivery','Eager or mocked execution bypasses broker and worker behaviour. It is useful for logic, but does not establish retry or acknowledgement guarantees.']],checklist:['Happy path asserts response and meaningful side effects','Invalid input and not-found behaviour are covered','Authentication and authorisation are tested where applicable','External timeouts are deterministic','Database and worker integration risks have dedicated checks'],sources:[['Flask testing','https://flask.palletsprojects.com/en/stable/testing/'],['FastAPI testing','https://fastapi.tiangolo.com/tutorial/testing/'],['Django testing','https://docs.djangoproject.com/en/6.0/topics/testing/overview/']]
}
];
export const getWorkflow = slug => workflows.find(w => w.slug === slug);
