# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Pipeline de sourcing immobilier automatisé ("ImmoRadar") pour l'achat-revente en Ile-de-France. Le projet orchestre n8n + API MoteurImmo + Supabase + Telegram pour détecter et scorer des annonces immobilières en temps réel.

## Architecture

```
MoteurImmo API (56+ plateformes)
        │
        ▼
   n8n Workflows ──────────────► Supabase (PostgreSQL)
   (self-hosted)                  tables: annonces, historique_prix
        │
        ├── DVF API (enrichissement transactions réelles)
        │
        ▼
   Telegram Bot (alertes)
```

**4 workflows n8n** (IDs dans la mémoire projet) :
1. **Polling Principal** — Cron 30min, fetch MoteurImmo, scoring 5 critères, dedup Supabase, enrichissement DVF, notification Telegram
2. **DeletedAds Quotidien** — Cron 10h, détection retrait-republication (signal vendeur motivé)
3. **Health Check** — Cron 2h, vérifie l'activité du pipeline
4. **Analyse Annonce** — Déclenché via Telegram, analyse basique (pas de LLM encore)

## MCP Servers

Configurés dans `.mcp.json` (gitignored car contient des credentials) :
- **n8n-mcp** : gestion des workflows n8n (CRUD, exécution, validation)
- **supabase** : gestion de la base de données (migrations, SQL, tables)
- **notion** : documentation externe

## Repo Structure

- `_bmad-output/planning-artifacts/` — Product brief, PRD, recherches marché/domaine/technique
- `_bmad-output/implementation-artifacts/` — Plan d'implémentation, système de sourcing (filtres, scoring, grilles)
- `_bmad/` — BMad framework (skills, ne pas modifier)
- `docs/` — Vide pour l'instant

Le code des workflows n8n vit dans n8n lui-même (pas dans le repo). Les fichiers JS qui étaient dans `n8n/` ont été supprimés.

## Key Domain Concepts

- **Scoring** : 5 critères pondérés sur 100 — priceGap (35%), baisse prix (20%), motivation vendeur (20%), potentiel travaux/DPE (15%), localisation GPE (10%) + bonus étage (+2 pts étage 2-3, +5 pts étage 4+). RDC exclu automatiquement.
- **Enrichissement DVF** : tendance prix (comparaison 0-12 mois vs 12-24 mois), liquidité marché (FORTE >15 tx, MOYENNE 5-15, FAIBLE <5)
- **Seuil enrichissement DVF** : score > 60
- **Zones cibles** : Val-de-Marne (94) + Bagneux (92) + tout Paris
- **Exclusions** : viagers, nue-propriété, biens loués/occupés
- **Cible** : T2 30-50m² DPE F/G, prix max 250k EUR
- **Coûts rénovation** : 1 000 €/m² (Paris), 800 €/m² (hors Paris)
- **Critère marge** : une annonce à marge négative n'est jamais intéressante
- **Pause nocturne** : 3h-9h

## Format de présentation des annonces

Quand l'utilisateur demande des annonces (top du jour, recherche, favoris...), toujours utiliser ce format pour chaque annonce, identique au format Telegram du pipeline. Ne présenter que les annonces à marge positive sauf demande explicite.

```
🔴🔴🔴 SCORE: XX/100 - URGENT 🔴🔴🔴        (si score > 80)
🟡🟡🟡 SCORE: XX/100 - A ETUDIER 🟡🟡🟡    (si score 60-80)
📈 Score: XX/100 | 🎯 SURVEILLER              (si score 40-60)

🏠 T{nb_pieces} {surface}m² - {commune} ({code_postal})
💰 {prix} € | {prix_m2} €/m²
🏢 DPE: {dpe} | Étage: {etage}e | {nb_pieces} pièces
📅 Publiée il y a {jours} jours
📊 Médiane: {prix_median} €/m² | Écart: {price_gap}% | Baisse: {price_drop}%

💵 Estimation marge nette ({source: DVF ou médiane commune})
    Revente: {prix_revente} €
    Notaire: -{frais_notaire} €
    Réno: -{cout_reno} €
    Agence: -{frais_agence} €
    Marge: {marge} €
    RP = exonéré | non-RP = {marge_non_rp} €

📞 {Particulier ou nom agence} | {téléphone}
🔗 {url}
```

Si la marge n'est pas en base (marge_nette_estimee NULL), la recalculer avec la formule :
- prix_revente = surface × prix_median_commune
- frais_notaire = prix × 8%
- réno = surface × 1000 (Paris 75xxx) ou 800 (autres)
- agence = prix_revente × 4%
- marge = prix_revente - agence - prix - notaire - réno

## Supabase — Référence données

**Project ID** : `nzlioyfmwtmlasidcgcg` (région eu-west-3)
**Outil** : `mcp__supabase__execute_sql` avec `project_id: "nzlioyfmwtmlasidcgcg"`

### Table `annonces`

| Colonne | Type | Description |
|---------|------|-------------|
| id | UUID PK | Identifiant interne |
| moteurimmo_id | VARCHAR UNIQUE | ID source MoteurImmo (dedup) |
| titre | TEXT | Titre de l'annonce |
| prix | INTEGER | Prix demandé en € |
| surface | REAL | Surface en m² |
| prix_m2 | REAL | Prix au m² (prix/surface) |
| commune | VARCHAR | Nom de la commune |
| code_postal | VARCHAR | Code postal (75xxx = Paris) |
| adresse | TEXT | Adresse (souvent vide) |
| nb_pieces | INTEGER | Nombre de pièces (T1=1, T2=2...) |
| dpe | CHAR(1) | Diagnostic énergie A-G (F/G = passoire, cible réno) |
| etage | INTEGER | Étage (0=RDC exclu, null=inconnu) |
| price_gap | REAL | Écart vs médiane commune (-0.20 = 20% sous marché) |
| price_drop | REAL | Baisse de prix depuis publication (0.10 = -10%) |
| prix_median_commune | REAL | Prix médian €/m² de la commune (source MoteurImmo) |
| score | INTEGER 0-100 | Score composite pondéré (voir Scoring ci-dessus) |
| priorite | VARCHAR | URGENT (>80), A_ETUDIER (60-80), SURVEILLER (40-60), IGNORER (<40 ou marge<=0) |
| marge_nette_estimee | INTEGER | Marge nette estimée en € (revente - achat - notaire - réno - agence) |
| url | TEXT | Lien vers l'annonce source |
| publisher_type | VARCHAR | 'pro' ou 'individual' |
| publisher_name | VARCHAR | Nom agence ou particulier |
| publisher_phone | VARCHAR | Téléphone du vendeur |
| statut | VARCHAR | ACTIF, RETIRE, REJETE, VISITE, OFFRE |
| raison_rejet | TEXT | Raison si rejeté |
| publication_date | TIMESTAMP | Date de première publication |
| created_at | TIMESTAMP | Date d'insertion en base |
| updated_at | TIMESTAMP | Dernière mise à jour |
| latitude/longitude | REAL | Coordonnées GPS |
| notes | TEXT | Notes manuelles de l'utilisateur |
| etape | TEXT | Étape du suivi (libre) |
| favori | BOOLEAN | Marqué comme favori |

### Table `historique_prix`

| Colonne | Type | Description |
|---------|------|-------------|
| id | UUID PK | |
| annonce_id | UUID FK → annonces.id | |
| prix | INTEGER | Prix à cette date |
| score | INTEGER | Score à cette date |
| price_gap | REAL | Écart marché à cette date |
| snapshot_date | TIMESTAMP | Date du snapshot |

### Formule de marge nette

```
prix_revente    = surface × dvf_prix_m2 (ou prix_median_commune si pas de DVF)
frais_notaire   = prix × 8%
cout_renovation = surface × 1000 €/m² (Paris) ou 800 €/m² (hors Paris)
frais_agence    = prix_revente × 4%
marge_nette     = prix_revente - frais_agence - prix - frais_notaire - cout_renovation
```

**Règle absolue** : marge négative = annonce non intéressante, ne jamais recommander.

### Requêtes SQL fréquentes

```sql
-- Top annonces du jour avec marge positive
SELECT titre, commune, prix, surface, score, priorite, marge_nette_estimee, price_gap, dpe, url
FROM annonces WHERE created_at::date = CURRENT_DATE AND marge_nette_estimee > 0
ORDER BY score DESC;

-- Meilleures marges toutes dates
SELECT titre, commune, prix, surface, score, marge_nette_estimee, price_gap, dpe, url, created_at
FROM annonces WHERE marge_nette_estimee > 0 AND statut = 'ACTIF'
ORDER BY marge_nette_estimee DESC LIMIT 20;

-- Annonces par commune
SELECT commune, COUNT(*) as nb, AVG(prix_m2)::int as moy_m2, AVG(score)::int as moy_score
FROM annonces WHERE statut = 'ACTIF' GROUP BY commune ORDER BY nb DESC;

-- Évolution prix d'une annonce
SELECT h.snapshot_date, h.prix, h.score, h.price_gap
FROM historique_prix h JOIN annonces a ON a.id = h.annonce_id
WHERE a.moteurimmo_id = '...' ORDER BY h.snapshot_date;

-- Annonces favorites / en suivi
SELECT * FROM annonces WHERE favori = true OR etape IS NOT NULL ORDER BY score DESC;
```

## Workflows n8n — IDs

| Workflow | ID | Actif |
|----------|-----|-------|
| Polling Principal | iyAsvUjtr6NPm8hc | oui |
| Webhook MoteurImmo | EjAbgVJEnBO432UF | oui |
| DeletedAds Quotidien | xTBo0VwNb5bMKa3N | oui |
| Health Check | ZugZ1jK0lSGS1wfW | oui |
| Agent Telegram | BZ6nmrqHbfZfPw84 | oui |
| Digest Top 5 | SxVhmyShywch0Oqk | oui |
| SQL Query (sub) | YB5HVvLL5pxN3ZFn | non |

## Common Operations

```bash
# Lister les workflows n8n
# Utiliser le MCP n8n-mcp : mcp__n8n-mcp__n8n_list_workflows

# Exécuter du SQL sur Supabase
# mcp__supabase__execute_sql avec project_id "nzlioyfmwtmlasidcgcg"

# Voir les exécutions récentes d'un workflow
# mcp__n8n-mcp__n8n_executions

# Modifier un node n8n
# mcp__n8n-mcp__n8n_update_partial_workflow avec patchNodeField
```

## Language

Le projet est entièrement en français (documentation, messages Telegram, noms de tables/colonnes). Conserver le français pour tout nouveau contenu.
