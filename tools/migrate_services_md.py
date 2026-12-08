#!/usr/bin/env python3
"""One-off, reproducible migration of services.md -> data/*.json.

services.md is never modified. Re-running this script regenerates the data
files from it, so run it only if you want to discard manual edits to data/.

Usage: python tools/migrate_services_md.py
"""
import collections
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "services.md"
OUT = ROOT / "data"
SCHEMA_VERSION = "1.0.0"
SCHEMA_DIR_REL = "schema"

# --------------------------------------------------------------------------
# Vocabularies
# --------------------------------------------------------------------------
CONNECTIVITY_KINDS = [
    ("publicEndpoint", "Public endpoint", "Public endpoint"),
    ("privateEndpoint", "Private endpoint (Private Link)", "Private endpoint (Private Link)"),
    ("vnetIntegration", "VNet integration / injection", "VNet integration / injection"),
    ("serviceEndpoints", "Service endpoints", "Service endpoints"),
    ("otherExposure", "Other exposure", "Other exposure"),
]
KIND_BY_LABEL = {label: kid for kid, _, label in CONNECTIVITY_KINDS}

STATUS_BY_SOURCE_LABEL = {
    "Not documented": "not-documented",
    "N/A": "not-applicable",
    "Classical only (documented)": "classical-only-documented",
    "PQ hybrid documented": "pq-hybrid-documented",
}
SERVICE_STATUS_BY_TABLE_LABEL = {
    "Not documented": "not-documented",
    "N/A": "not-applicable",
    "Classical only documented on some endpoints; no PQ": "classical-only-documented",
    "PQ hybrid documented (see entry for scope)": "pq-hybrid-documented",
}

ID_OVERRIDES = {
    "Microsoft Entra ID (formerly Azure AD)": "microsoft-entra-id",
    "Azure Kubernetes Service (AKS)": "azure-kubernetes-service",
}


def slugify(text, max_len=None):
    t = re.sub(r"`", "", text)
    t = t.replace("&", " and ").replace("+", " ")
    t = re.sub(r"[^A-Za-z0-9]+", "-", t).strip("-").lower()
    if max_len and len(t) > max_len:
        t = t[:max_len].rsplit("-", 1)[0]
    return t


# --------------------------------------------------------------------------
# Curated structured PQC algorithm data.
# Only the 16 endpoints whose source status is "PQ hybrid documented" get
# structured items; every item restates something the source says explicitly.
# --------------------------------------------------------------------------
def alg(name, function, form=None, availability="available", enablement="unspecified",
        standard=None, note=None):
    d = {"name": name, "function": function}
    if form:
        d["form"] = form
    d["availability"] = availability
    d["enablement"] = enablement
    if standard:
        d["standard"] = standard
    if note:
        d["note"] = note
    return d


def hyb3(enablement="opt-in"):
    return [alg(n, "key-exchange", "hybrid", enablement=enablement)
            for n in ("x25519_mlkem768", "secp256r1_mlkem768", "secp384r1_mlkem1024")]


def afd_groups():
    return [
        alg("SecP256r1MLKEM768", "key-exchange", "hybrid", enablement="default-on",
            note="In the Standard (default) and Enhanced key exchange policies."),
        alg("X25519MLKEM768", "key-exchange", "hybrid", enablement="default-on",
            note="In the Standard (default) policy and selectable in a Custom policy; not in the Enhanced policy."),
        alg("SecP384r1MLKEM1024", "key-exchange", "hybrid", enablement="opt-in",
            note="Selectable in a Custom key exchange policy; not listed in the Standard or Enhanced policies."),
    ]


PLATFORM = {"kind": "service"}
OS = {"kind": "operating-system"}
VIA_AFD = {"kind": "other-service", "serviceId": "azure-front-door"}

CURATED = {
    # (service name, index among that service's pq-hybrid-documented endpoints)
    ("App Service", 0): (PLATFORM, [alg("X25519MLKEM768", "key-exchange", "hybrid", enablement="default-on",
                                        note="Platform-managed and automatic; needs a TLS 1.3 client that supports the group, others fall back to classical.")]),
    ("App Service", 1): (PLATFORM, [alg("X25519MLKEM768", "key-exchange", "hybrid", enablement="default-on",
                                        note="Managed by the platform on the client-to-front-end connection in both ASE v3 and multitenant App Service.")]),
    ("Azure Dedicated Host", 0): (OS, hyb3()),
    ("Azure Front Door", 0): (PLATFORM, afd_groups()),
    ("Azure Functions", 0): (PLATFORM, [alg("X25519MLKEM768", "key-exchange", "hybrid", enablement="default-on",
                                            note="Negotiated automatically with TLS 1.3 clients; no app setting to enable or require it.")]),
    ("Azure Key Vault", 0): (PLATFORM, [
        alg("MLDsa44", "signature", "pure", availability="unspecified",
            note="Key type Akp/AkpHsm; evidenced only by the prerelease .NET SDK reference (v4.11.0-beta.6)."),
        alg("MLDsa65", "signature", "pure", availability="unspecified",
            note="Key type Akp/AkpHsm; evidenced only by the prerelease .NET SDK reference (v4.11.0-beta.6)."),
        alg("MLDsa87", "signature", "pure", availability="unspecified",
            note="Key type Akp/AkpHsm; evidenced only by the prerelease .NET SDK reference (v4.11.0-beta.6)."),
        alg("AES-256 symmetric keys (AES-KW, AES-GCM, AES-CBC)", "symmetric-encryption",
            note="Documented as quantum-resistant per CNSA 2.0 for Key Vault Premium and Managed HSM; a statement about key strength, not the TLS channel."),
    ]),
    ("Azure Local", 0): (OS, [
        alg("Hybrid PQC key exchange in TLS 1.3", "key-exchange", "hybrid",
            note="July 2026 OS security update (KB5099536)."),
        alg("ML-KEM post-quantum key exchange in TLS 1.3", "key-exchange", "pure",
            note="October 2026 OS security update (KB5126646)."),
        alg("Composite classical+PQ signature/key formats", "signature", "composite",
            note="July 2026 OS security update (KB5099536)."),
        alg("PQC certificate enrollment / CA improvements", "certificates",
            note="August 2026 OS security update (KB5120233)."),
        alg("x25519_mlkem768", "key-exchange", "hybrid", enablement="opt-in",
            note="Named in the Windows TLS supported-groups page (disabled by default there); the Azure Local pages do not say which groups are used or whether they are on by default."),
        alg("secp256r1_mlkem768", "key-exchange", "hybrid", enablement="opt-in",
            note="Named in the Windows TLS supported-groups page (disabled by default there); the Azure Local pages do not say which groups are used or whether they are on by default."),
        alg("secp384r1_mlkem1024", "key-exchange", "hybrid", enablement="opt-in",
            note="Named in the Windows TLS supported-groups page (disabled by default there); the Azure Local pages do not say which groups are used or whether they are on by default."),
        alg("mlkem512", "key-exchange", "pure", enablement="opt-in",
            note="Listed among the Windows ML-KEM TLS groups (TLS 1.3 only), disabled by default."),
        alg("mlkem768", "key-exchange", "pure", enablement="opt-in",
            note="Listed among the Windows ML-KEM TLS groups (TLS 1.3 only), disabled by default."),
        alg("mlkem1024", "key-exchange", "pure", enablement="opt-in",
            note="Listed among the Windows ML-KEM TLS groups (TLS 1.3 only), disabled by default."),
    ]),
    ("Azure Spot Virtual Machines", 0): (OS, hyb3()),
    ("Azure Web Application Firewall", 0): (VIA_AFD, afd_groups()),
    ("Content Delivery Network", 0): (VIA_AFD, afd_groups()),
    ("Microsoft Entra External ID", 0): (VIA_AFD, afd_groups()),
    ("Virtual Machine Scale Sets", 0): (OS, hyb3()),
    ("Virtual Machines", 0): (OS, hyb3()),
    ("Windows for IoT", 0): (OS, hyb3() + [
        alg("Post-quantum crypto APIs (ML-KEM / ML-DSA)", "cryptographic-api", standard="FIPS 203, FIPS 204",
            note="Listed in the Windows 11 IoT Enterprise 26H2 what's-new page (CNG, Cryptography and .NET)."),
        alg("Standalone ML-KEM for TLS", "key-exchange", "pure", availability="unspecified",
            note="Non-hybrid wording on the IoT what's-new page; not broken down by group."),
    ]),
    ("Windows Server", 0): (OS, hyb3()),
    ("Windows Server", 1): (OS, [
        alg("ML-DSA", "signature", "pure", standard="FIPS 204",
            note="Phase 1; AD CS on Windows Server 2025 with the 2026-05 update (KB5087539) or later."),
        alg("ML-KEM", "key-exchange", "pure", availability="planned", note="Phase 2."),
        alg("Composite ML-DSA", "signature", "composite", availability="planned", note="Phase 2."),
        alg("Composite ML-KEM", "key-exchange", "composite", availability="planned", note="Phase 2."),
    ]),
}

# --------------------------------------------------------------------------
# Parsing helpers
# --------------------------------------------------------------------------
LINK_RE = re.compile(r"\[((?:[^\[\]]|\[[^\]]*\])*)\]\((https?://[^)\s]+)\)")
URL_RE = re.compile(r"https?://[^\s;,)\]]+")
REF_RE = re.compile(r"\[([A-Z][A-Z0-9]*)\]")
CHECK_KW = re.compile(r"check|search", re.I)
ROLE_ONLY_RESIDUE = re.compile(r"^(?:also\s+)?(?:all\s+|both\s+)?(?:pages?\s+)?checked[:\s–-]*$", re.I)


def classify_facet(text, kind=None):
    t = text.strip()
    first = re.split(r"(?<=[.;])\s", t, maxsplit=1)[0]
    limited = re.search(r"\bonly\b|\bbut\b|\bunless\b|\bexcept\b|not supported|not for\b|\bpreview\b", first, re.I)
    if re.match(r"^(Not documented|None documented)\b", t):
        return "not-documented"
    if kind == "otherExposure":
        return "unclassified"  # descriptive facet: not a support/no-support question
    if re.match(r"^Not listed\b", t) and re.search(r"Not documented\.?$", t):
        return "not-documented"
    if re.match(r"^(Not applicable|N/A)\b", t):
        return "unclassified" if re.search(r"not documented", first, re.I) else "not-applicable"
    if re.match(r"^(Not supported|Not offered)\b(?! for)", t):
        return "not-supported"
    if re.match(r"^(No|None)\b(?! for\b)", t) and not re.search(r"unless|by default|except|only|optional|\bbut\b", first, re.I):
        return "not-supported"
    if re.match(r"^(Yes|Supported|GA)\b", t):
        return "conditional" if limited else "supported"
    return "unclassified"


def parse_service_sources(text):
    """Service-level 'Sources' line: bare URLs, [LABEL] refs, optional (annotations)."""
    items = []
    for chunk in re.split(r"\s*;\s*", text.strip()):
        # keep a trailing parenthetical as a note on the item it follows
        pos = 0
        pending = []
        for m in re.finditer(r"\[([A-Z][A-Z0-9]*)\]|(https?://[^\s;,)\]]+)", chunk):
            pending.append((m.start(), m.end(), m.group(1), m.group(2)))
        note_m = re.search(r"\(([^()]*)\)\s*$", chunk)
        note = note_m.group(1).strip() if note_m else None
        # url inside the note text belongs to the note, not to a new source entry
        note_start = note_m.start() if note_m else len(chunk)
        entries = [p for p in pending if p[0] < note_start]
        for k, (s, e, ref, url) in enumerate(entries):
            it = {"ref": ref} if ref else {"url": url.rstrip(".")}
            if note and k == len(entries) - 1:
                it["note"] = note
            items.append(it)
        if not entries and chunk.strip():
            raise ValueError("unparsed source chunk: " + chunk)
    return items


def parse_endpoint_sources(text):
    """Endpoint 'Source' line: markdown links + 'checked' annotations."""
    sources, residue = [], []
    pos = 0
    checked_mode = False
    group = []  # indices of links in the current sentence group
    for m in LINK_RE.finditer(text):
        seg = text[pos:m.start()]
        pos = m.end()
        residue.append(seg)
        if re.search(r"\.\s", seg) or (seg.strip().startswith(".")):
            checked_mode = False
            group = []
        if re.search(r"\b(?:related|reference)\s*:\s*$", seg, re.I):
            checked_mode = False
        if CHECK_KW.search(seg):
            checked_mode = True
        sources.append({"title": m.group(1).strip(), "url": m.group(2), "role": "checked" if checked_mode else "cited"})
        group.append(len(sources) - 1)
        # suffix annotation e.g. "(checked: no PQC content)"
        suffix = re.match(r"\s*\(([^()]*)", text[pos:])
        if suffix and CHECK_KW.search(suffix.group(1)):
            for gi in group:
                sources[gi]["role"] = "checked"
    residue.append(text[pos:])
    leftover = " ".join(r.strip() for r in residue)
    leftover = re.sub(r"(?:\s*,)+\s*(?=\))", "", leftover)  # "(same section in , , )" -> "(same section in)"
    leftover = re.sub(r"\s+", " ", leftover).strip(" ;,.")
    # drop pure separators / role-only words, keep anything informative
    pieces = [p.strip(" ;,.:") for p in re.split(r"\s;\s|\s*;\s+", leftover)]
    keep = [p for p in pieces if p and not ROLE_ONLY_RESIDUE.match(p) and re.search(r"[A-Za-z]", p)]
    note = "; ".join(keep) if keep else None
    return sources, note


def md_plain(s):
    return re.sub(r"[`*]", "", s)


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------
def main():
    lines = SRC.read_text(encoding="utf-8").split("\n")
    idx = {l: i for i, l in enumerate(lines) if l.startswith("## ")}
    cat_start = idx["## AI + machine learning"]
    summ_start = idx["## Quantum readiness summary"]
    conn_start = idx["## Connectivity details"]

    # ---- header / meta
    header_notes = [l[2:] for l in lines[4:11] if l.startswith("- ")]
    intro = lines[2]
    unique_listed = int(re.search(r"\*\*Unique services listed: (\d+)\*\*", "\n".join(lines[:15])).group(1))
    retrieved = re.search(r"retrieved (\d{4}-\d{2}-\d{2})", intro).group(1)

    # ---- catalog
    categories = []
    listings = collections.OrderedDict()  # name -> list of dict
    cur = None
    cat_item = re.compile(r"^- \[(.+?)\]\((https?://\S+?)\)(?: \*\((Preview)\)\*)? - (.*)$")
    for i in range(cat_start, summ_start):
        l = lines[i]
        if l.startswith("## "):
            cur = {"id": slugify(l[3:]), "name": l[3:].strip(), "serviceNames": []}
            categories.append(cur)
            continue
        if not l.strip():
            continue
        m = cat_item.match(l)
        if not m:
            raise SystemExit(f"unparsed catalog line {i+1}: {l[:100]}")
        name, url, preview, desc = m.groups()
        desc = desc.replace("\u00a0", " ")
        listings.setdefault(name, []).append(
            {"category": cur["id"], "url": url, "preview": bool(preview), "description": desc})
        cur["serviceNames"].append(name)

    # ---- summary table
    table = {}
    t0 = next(i for i in range(summ_start, conn_start) if lines[i].startswith("| Service |"))
    for l in lines[t0 + 2:conn_start]:
        m = re.match(r"^\| (.+?) \| (.+?) \|$", l)
        if m:
            table[m.group(1)] = m.group(2)
    summary_intro = next(l for l in lines[summ_start:t0] if l.startswith("Summary of"))

    # ---- shared source labels
    shared = {}
    for l in lines[conn_start:]:
        m = re.match(r"^\[([A-Z0-9]+)\]: (https?://\S+)$", l)
        if m:
            shared[m.group(1)] = m.group(2)
    shared_line = next(l for l in lines[conn_start:conn_start + 8] if l.startswith("Shared sources cited by label"))
    shared_titles = {}
    for m in re.finditer(r"((?:\[[A-Z0-9]+\](?: / )?)+) ([^;.]+?)(?=;|\.\s*$|\.$)", shared_line.split(":", 1)[1]):
        for lab in re.findall(r"\[([A-Z0-9]+)\]", m.group(1)):
            shared_titles[lab] = m.group(2).strip()
    assert set(shared) == set(shared_titles), (set(shared) ^ set(shared_titles))
    connectivity_intro = lines[conn_start + 2]

    # ---- connectivity blocks
    blocks = collections.OrderedDict()
    cur_name = None
    for i in range(conn_start, len(lines)):
        l = lines[i]
        if l.startswith("### "):
            cur_name = l[4:].strip()
            blocks[cur_name] = []
        elif cur_name and not re.match(r"^\[[A-Z0-9]+\]: ", l):
            blocks[cur_name].append(l)
    assert len(blocks) == unique_listed, (len(blocks), unique_listed)
    assert set(blocks) == set(listings), set(blocks) ^ set(listings)

    # ---- ids
    ids = {}
    for name in blocks:
        sid = ID_OVERRIDES.get(name) or slugify(name)
        assert sid not in ids.values(), sid
        ids[name] = sid

    stats = collections.Counter()
    unclassified = collections.defaultdict(list)
    services = []
    for name, body in blocks.items():
        sid = ids[name]
        facets, endpoints_raw = {}, []
        caveats = sources = qsum = None
        i = 0
        in_eps = False
        cur_ep = None
        for l in body:
            if not l.strip():
                continue
            m = re.match(r"^- \*\*(.+?)\*\*:\s?(.*)$", l)
            if m:
                label, val = m.groups()
                in_eps = label == "Endpoints assessed"
                if label in KIND_BY_LABEL:
                    facets[KIND_BY_LABEL[label]] = val.strip()
                elif label == "Caveats":
                    caveats = val.strip()
                elif label == "Sources":
                    sources = val.strip()
                elif label == "Quantum readiness summary":
                    qsum = val.strip()
                elif label == "Endpoints assessed":
                    pass
                else:
                    raise SystemExit(f"{name}: unknown label {label}")
                continue
            m = re.match(r"^  - \*\*(.*)\*\*$", l)
            if m and in_eps:
                cur_ep = {"title": m.group(1).strip()}
                endpoints_raw.append(cur_ep)
                continue
            m = re.match(r"^    - \*\*(.+?)\*\*:\s?(.*)$", l)
            if m and cur_ep is not None:
                cur_ep[m.group(1)] = m.group(2).strip()
                continue
            raise SystemExit(f"{name}: unparsed line: {l[:120]}")
        assert set(facets) == set(KIND_BY_LABEL.values()), name
        assert caveats is not None and sources is not None and qsum is not None and endpoints_raw, name

        # connectivity
        conn = {}
        for kid, _, _ in CONNECTIVITY_KINDS:
            av = classify_facet(facets[kid], kid)
            stats[f"facet:{kid}:{av}"] += 1
            if av == "unclassified":
                unclassified[kid].append(name)
            conn[kid] = {"availability": av, "text": facets[kid]}

        # endpoints
        used_ids = set()
        eps = []
        pq_idx = 0
        for e in endpoints_raw:
            for k in ("PQ status", "Protocols / TLS", "PQC / hybrid algorithms", "Notes", "Source"):
                assert k in e, (name, e["title"], k)
            eid = slugify(md_plain(e["title"]), 64) or "endpoint"
            base, n = eid, 2
            while eid in used_ids:
                eid = f"{base}-{n}"
                n += 1
            used_ids.add(eid)

            raw = e["PQ status"]
            qualifier = None
            parts = None
            if raw in STATUS_BY_SOURCE_LABEL:
                status = STATUS_BY_SOURCE_LABEL[raw]
            else:
                mq = re.match(r"^(PQ hybrid documented) \((.+)\)$", raw)
                mm = re.match(r"^(N/A|Not documented) \(([^()]+)\); (N/A|Not documented) \(([^()]+)\)$", raw)
                if mq:
                    status, qualifier = STATUS_BY_SOURCE_LABEL[mq.group(1)], mq.group(2)
                elif mm:
                    status = "mixed"
                    parts = [{"scope": mm.group(2), "status": STATUS_BY_SOURCE_LABEL[mm.group(1)]},
                             {"scope": mm.group(4), "status": STATUS_BY_SOURCE_LABEL[mm.group(3)]}]
                else:
                    raise SystemExit(f"{name}: unknown PQ status {raw!r}")
            readiness = {"status": status}
            if qualifier:
                readiness["qualifier"] = qualifier
            if parts:
                readiness["parts"] = parts
            algorithms = {"text": e["PQC / hybrid algorithms"]}
            if status == "pq-hybrid-documented":
                provider, items = CURATED[(name, pq_idx)]
                pq_idx += 1
                readiness["provider"] = dict(provider)
                algorithms["items"] = items
                stats["curated"] += 1
            stats[f"endpoint-status:{status}"] += 1

            srcs, snote = parse_endpoint_sources(e["Source"])
            assert srcs, (name, e["title"])
            ep = {"id": eid, "title": e["title"], "readiness": readiness,
                  "protocols": e["Protocols / TLS"], "algorithms": algorithms}
            if e["Notes"] not in ("—", "-", ""):
                ep["notes"] = e["Notes"]
            else:
                stats["notes-empty-omitted"] += 1
            ep["sources"] = srcs
            if snote:
                ep["sourcesNote"] = snote
            stats["endpoint-sources:" + "+".join(sorted({s["role"] for s in srcs}))] += 1
            eps.append(ep)

        tbl = SERVICE_STATUS_BY_TABLE_LABEL[table[name]]
        stats[f"service-status:{tbl}"] += 1

        # catalog
        ls = listings[name]
        prev = {l["preview"] for l in ls}
        assert len(prev) == 1, f"inconsistent preview marker for {name}"
        svc = {
            "$schema": f"../{SCHEMA_DIR_REL}/service.schema.json",
            "schemaVersion": SCHEMA_VERSION,
            "id": sid,
            "name": name,
            "categories": [l["category"] for l in ls],
            "description": ls[0]["description"],
            "url": ls[0]["url"],
        }
        diffs = {l["category"]: l["description"] for l in ls if l["description"] != ls[0]["description"]}
        if diffs:
            svc["descriptionByCategory"] = diffs
            stats["descriptionByCategory"] += 1
        if len({l["url"] for l in ls}) > 1:
            stats["url-variants-collapsed"] += 1
        if prev == {True}:
            svc["lifecycle"] = "preview"
        svc["connectivity"] = conn
        svc["caveats"] = caveats
        svc["sources"] = parse_service_sources(sources)
        svc["pqc"] = {"status": tbl, "summary": qsum}
        svc["endpoints"] = eps
        services.append(svc)

    # ---- write
    (OUT / "services").mkdir(parents=True, exist_ok=True)
    for old in (OUT / "services").glob("*.json"):
        old.unlink()

    def dump(path, obj):
        path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")

    for s in services:
        dump(OUT / "services" / f"{s['id']}.json", s)

    cat_out = []
    for n, c in enumerate(categories, 1):
        cat_out.append({"id": c["id"], "name": c["name"], "order": n,
                        "serviceIds": [ids[x] for x in c["serviceNames"]]})
    dump(OUT / "categories.json", {
        "$schema": f"./{SCHEMA_DIR_REL}/categories.schema.json",
        "schemaVersion": SCHEMA_VERSION, "categories": cat_out})

    status_vocab = [
        ("pq-hybrid-documented", "PQ hybrid documented",
         "Official documentation describes post-quantum (hybrid or other PQ) support for this path. Source label \"PQ hybrid documented\"; "
         "the source also uses it for PQ signature support (e.g. ML-DSA), so read algorithms.items[].function for what is actually PQ. "
         "Not a claim that PQ is enabled by default; see algorithms.items[].enablement.",
         ["PQ hybrid documented", "PQ hybrid documented (see entry for scope)"]),
        ("classical-only-documented", "Classical only (documented)",
         "Official documentation lists only classical algorithms for this path. Does not mean the docs state that PQ is unsupported. "
         "At service level: classical-only documented on some endpoints, no PQ documented on any.",
         ["Classical only (documented)", "Classical only documented on some endpoints; no PQ"]),
        ("not-documented", "Not documented",
         "The official Microsoft documentation examined does not mention PQC for this path. NOT the same as unsupported or classical-only.",
         ["Not documented"]),
        ("not-applicable", "Not applicable",
         "PQC assessment does not apply (e.g. retired service, control-plane-only service, no TLS termination).",
         ["N/A"]),
        ("mixed", "Mixed",
         "Endpoint covers several scopes with different statuses in the source; see readiness.parts.",
         ["N/A (platform channels); Not documented (hybrid VPN/ExpressRoute)"]),
    ]
    meta = {
        "$schema": f"./{SCHEMA_DIR_REL}/meta.schema.json",
        "schemaVersion": SCHEMA_VERSION,
        "dataset": {
            "name": "Azure services PQC readiness",
            "datasetVersion": "1.0.0",
            "generatedFrom": "services.md",
            "catalogRetrievedOn": retrieved,
            "serviceCount": unique_listed,
        },
        "source": {
            "file": "services.md",
            "catalogUrl": "https://azure.microsoft.com/en-us/products/",
            "documentationUrl": "https://learn.microsoft.com/en-us/azure/",
            "intro": intro,
            "notes": header_notes,
            "readinessSummaryIntro": summary_intro,
            "connectivityIntro": connectivity_intro,
            "sharedSourcesIntro": shared_line,
        },
        "sharedReferences": {k: {"title": shared_titles[k], "url": shared[k]} for k in shared},
        "vocabularies": {
            "pqcStatuses": [{"id": i, "label": l, "description": d, "sourceLabels": s} for i, l, d, s in status_vocab],
            "connectivityKinds": [{"id": i, "label": l, "sourceLabel": s, "order": n}
                                  for n, (i, l, s) in enumerate(CONNECTIVITY_KINDS, 1)],
            "facetAvailability": [
                {"id": "supported", "label": "Supported",
                 "description": "Facet text opens with an affirmative statement (Yes / Supported / GA) and the first sentence has no restriction keyword."},
                {"id": "conditional", "label": "Supported with conditions",
                 "description": "Facet text opens affirmatively but the first sentence contains a restriction keyword (only / but / unless / except / not supported / not for / preview). Read the text."},
                {"id": "not-supported", "label": "Not supported",
                 "description": "Facet text opens with an unconditional negative (Not supported / Not offered / No / None)."},
                {"id": "not-applicable", "label": "Not applicable",
                 "description": "Facet text opens with Not applicable / N/A."},
                {"id": "not-documented", "label": "Not documented",
                 "description": "Facet text says Not documented. NOT the same as not supported."},
                {"id": "unclassified", "label": "See text",
                 "description": "Text is qualified, mixed or descriptive and was deliberately not reduced to one value."},
            ],
            "sourceRoles": [
                {"id": "cited", "label": "Cited", "description": "Page the source cites for the finding."},
                {"id": "checked", "label": "Checked", "description": "Page the source reports as reviewed; per the source it contained no relevant PQC statement."},
            ],
            "algorithmFunctions": [
                {"id": "key-exchange", "label": "Key exchange"}, {"id": "signature", "label": "Digital signature"},
                {"id": "certificates", "label": "Certificates / PKI"}, {"id": "cryptographic-api", "label": "Cryptographic API"},
                {"id": "symmetric-encryption", "label": "Symmetric encryption"}],
            "algorithmForms": [
                {"id": "hybrid", "label": "Hybrid (classical + PQ)"}, {"id": "pure", "label": "Pure PQ"},
                {"id": "composite", "label": "Composite"}],
            "algorithmAvailability": [
                {"id": "available", "label": "Available now"}, {"id": "planned", "label": "Planned"},
                {"id": "preview", "label": "Preview"}, {"id": "unspecified", "label": "Not specified by source"}],
            "algorithmEnablement": [
                {"id": "default-on", "label": "On by default"}, {"id": "opt-in", "label": "Opt-in"},
                {"id": "unspecified", "label": "Not specified by source"}],
            "providerKinds": [
                {"id": "service", "label": "Provided by the service itself"},
                {"id": "other-service", "label": "Provided by another Azure service"},
                {"id": "operating-system", "label": "Provided by the operating system"}],
        },
    }
    dump(OUT / "meta.json", meta)

    # ---- report
    print(f"services written: {len(services)}")
    print(f"categories: {len(categories)}")
    for k in sorted(stats):
        print(f"  {k}: {stats[k]}")
    print("unclassified facets:", {k: len(v) for k, v in unclassified.items()})


if __name__ == "__main__":
    sys.exit(main())
