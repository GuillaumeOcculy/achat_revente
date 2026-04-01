---
stepsCompleted: [step-01-init, step-02-discovery, step-02b-vision, step-02c-executive-summary, step-03-success, step-04-journeys, step-05-domain, step-06-innovation, step-07-project-type, step-08-scoping, step-09-functional, step-10-nonfunctional, step-11-polish, step-12-complete]
status: complete
completedAt: '2026-03-31'
classification:
  projectType: api_backend_integration
  domain: proptech_immobilier
  complexity: medium
  projectContext: greenfield
inputDocuments:
  - product-brief-achat_revente.md
  - product-brief-achat_revente-distillate.md
  - domain-achat-revente-particulier-research-2026-03-30.md
  - market-quartiers-biens-cibles-94-paris-research-2026-03-30.md
  - market-quartiers-agreables-idf-paris-research-2026-03-31.md
  - technical-api-moteurimmo-sourcing-achat-revente-research-2026-03-31.md
workflowType: 'prd'
briefCount: 2
researchCount: 4
brainstormingCount: 0
projectDocsCount: 0
lastStep: 1
---

# Product Requirements Document - achat_revente

**Author:** Onizuka
**Date:** 2026-03-31

## Executive Summary

Le sourcing immobilier pour l'achat-revente en tant que particulier repose aujourd'hui sur un processus entièrement manuel : veille fragmentée sur 3-4 plateformes, évaluation à l'instinct, calculs de marge approximatifs. Les meilleures affaires — passoires thermiques sous-cotées en zones de valorisation GPE — disparaissent en quelques heures, bien avant qu'un investisseur particulier n'ait le temps de les identifier et les qualifier.

Ce projet construit un **pipeline de sourcing automatisé** orchestré par n8n qui agrège 56+ plateformes via l'API MoteurImmo, score chaque annonce sur des critères spécifiques à l'achat-revente (prix sous marché, motivation vendeur, potentiel travaux, localisation), valide la rentabilité via les données de transactions réelles DVF, et délivre des alertes Telegram toutes les 30 minutes avec une fiche de décision complète incluant la marge nette estimée après tous les frais.

L'utilisateur cible est unique : un investisseur particulier basé en Val-de-Marne (94), budget 250k EUR, stratégie RP tournante sur des T2 passoires thermiques DPE F/G. L'objectif immédiat est de trouver un bien d'ici fin avril 2026. L'objectif long terme est de disposer d'un radar immobilier permanent qui s'affine avec chaque opération.

### Ce qui rend ce produit spécial

L'avantage concurrentiel en achat-revente n'est ni le capital ni l'expertise travaux — c'est la vitesse et la qualité du sourcing. Ce pipeline industrialise cet avantage en intégrant verticalement trois capacités qu'aucun outil grand public ne combine :

1. **Couverture exhaustive dédoublonnée** — 56+ sources en une requête, là où les alertes manuelles couvrent 3-4 sites avec des doublons.
2. **Scoring métier achat-revente** — le `priceGap` MoteurImmo (écart prix/médiane communale), croisé avec les signaux de motivation vendeur (retrait-republication via `/api/deletedAds`, baisses multiples, ancienneté) et le potentiel travaux (DPE, état). Ce n'est pas un filtre générique : c'est un modèle calibré pour détecter les opérations rentables.
3. **Validation par données réelles** — l'enrichissement DVF fournit les vrais prix de vente du quartier, et la fiche Telegram inclut la marge nette après frais de notaire, réno, portage et fiscalité. La décision se prend en 30 secondes sur des chiffres fiables, pas sur l'intuition.

Le timing est favorable : Vitry en baisse de -7%, GPE L15 qui arrive fin 2026, pression vendeuse forte sur les passoires G (interdiction location depuis janvier 2026), et stabilisation des taux d'emprunt.

## Project Classification

| Attribut | Valeur |
|----------|--------|
| **Type de projet** | Pipeline d'automatisation (API backend / intégration) |
| **Stack** | n8n (orchestration) + API MoteurImmo + API DVF + Supabase (PostgreSQL) + Telegram Bot |
| **Domaine** | PropTech / Immobilier — sourcing automatisé achat-revente |
| **Complexité** | Medium — intégrations API multiples, scoring métier, pas de compliance logicielle |
| **Contexte** | Greenfield — nouveau projet, aucun existant |

## Success Criteria

### User Success

- **Réactivité** : recevoir une alerte Telegram exploitable en < 30 min après publication d'une annonce sur n'importe laquelle des 56+ plateformes
- **Décision en 30 secondes** : la fiche Telegram contient toutes les infos nécessaires (score, marge nette, lien, contact) pour décider d'appeler ou passer — sans ouvrir un autre outil
- **Confiance dans les chiffres** : la marge nette affichée intègre tous les frais réels (notaire, réno, portage, fiscalité, agence), validée par les transactions DVF — pas une estimation optimiste
- **Zéro bruit la nuit** : pause automatique 3h-9h, aucune alerte ne réveille

### Business Success

- **Objectif court terme (avril 2026)** : identifier et déposer une offre sur un bien correspondant aux critères (T2 30-50m², DPE F/G, < 160k EUR, zone prioritaire)
- **Objectif moyen terme (3 mois)** : avoir un pipeline calibré — les poids du scoring reflètent les retours de visites réelles, le taux de faux positifs est connu et < 30%
- **Objectif long terme** : l'outil tourne en continu et alimente chaque nouvelle opération d'achat-revente, avec un dataset historique exploitable pour identifier les tendances de marché par quartier

### Technical Success

- **Disponibilité** : le pipeline n8n tourne sans interruption (hors pause nocturne), pas de polling raté
- **Quota API** : consommation MoteurImmo dans les limites du plan Agent (300 req/min, budget maîtrisé)
- **Intégrité des données** : aucune annonce en double dans Supabase (dédoublonnage par ID MoteurImmo), historique de prix complet sans trous

### Measurable Outcomes

| Métrique | Cible | Méthode de mesure |
|----------|-------|-------------------|
| Alertes pertinentes/jour (score > 60) | 3-10 | Compteur Supabase |
| Faux positifs (score > 60, non pertinent après analyse) | < 30% | Feedback manuel dans la DB |
| Délai publication → alerte | < 30 min | Timestamp MoteurImmo vs timestamp Telegram |
| Temps d'évaluation par fiche | < 1 min | Estimation usage |
| Bien trouvé + offre déposée | D'ici fin avril 2026 | Statut dans Supabase |

## Product Scope

### MVP — Minimum Viable Product (semaines 1-2)

- Pipeline n8n : polling API MoteurImmo toutes les 30 min, pause 3h-9h
- Détection annonces retirées-republiées via `/api/deletedAds` (1x/jour)
- Node de scoring JavaScript (5 critères pondérés, calibration manuelle sur 20-30 annonces)
- Enrichissement DVF pour biens score > 60 + calcul marge nette complète
- Alertes Telegram avec fiche formatée (score, marge nette, lien, contact)
- Base Supabase : tables `annonces` + `historique_prix`
- Zones configurées : 94 entier + Bagneux (92) + tout Paris (20 arrondissements)
- Exclusion automatique : viagers, nue-propriété, usufruit, biens loués/occupés

*Voir la section [Project Scoping & Phased Development](#project-scoping--phased-development) pour le détail des phases Growth, Vision, must-have/nice-to-have et l'analyse de risques.*

## User Journeys

### Journey 1 : Onizuka reçoit une alerte chaude — Success Path

**Scène d'ouverture :** Mardi 14h. Onizuka est au bureau, son téléphone vibre. Une notification Telegram : "SCORE: 82/100 — A ETUDIER". Un T2 de 38m² à Vitry-Plateau, DPE G, affiché à 128k EUR. PriceGap -22%. Baisse de 8% il y a 3 jours. Marge nette estimée : 18k EUR après tous les frais.

**Rising Action :** Il ouvre la fiche en 10 secondes. Prix/m² à 3 368 EUR, médiane commune à 4 275 EUR. DVF confirme : les dernières ventes dans la rue sont entre 4 800 et 5 200 EUR/m² pour du rénové. L'annonce est chez un particulier, numéro de téléphone affiché.

**Climax :** Onizuka appelle le vendeur 12 minutes après la publication. Personne d'autre n'a encore appelé. Il prend rendez-vous pour une visite samedi. L'annonce a été publiée il y a moins de 30 minutes.

**Resolution :** Après la visite, il confirme le potentiel. Les travaux sont estimés à 35k EUR (isolation + cuisine + SDB + peinture). Il dépose une offre à 120k EUR. Négociation, compromis signé à 125k EUR. Le pipeline a fait son travail : sourcing → scoring → décision → action, en moins de 4 jours.

### Journey 2 : Onizuka filtre le bruit — Edge Case / Faux positif

**Scène d'ouverture :** Dimanche 10h. 3 alertes arrivent d'un coup après la reprise du polling à 9h. Deux biens score 65, un bien score 71.

**Rising Action :** Le score 71 est un T2 à Choisy-le-Roi, 42m², 145k EUR, DPE F. Ça semble bien. Mais la marge nette affichée est à seulement 4k EUR — les frais de notaire + réno mangent presque tout l'écart. En plus, la fiche indique "copropriété 120 lots" — signal de charges élevées et travaux votés potentiels.

**Climax :** En 30 secondes, Onizuka voit que ce n'est pas une bonne affaire malgré le score correct. Il marque le bien comme "rejeté" dans Supabase avec la raison "marge insuffisante + grosse copro". Ce feedback enrichira la calibration du scoring.

**Resolution :** Les deux autres biens score 65 sont aussi des passes après lecture rapide. Onizuka n'a perdu que 2 minutes. Sans l'outil, il aurait passé 30 minutes à analyser ces 3 biens manuellement et serait arrivé à la même conclusion.

### Journey 3 : Onizuka calibre le scoring — Ops / Maintenance

**Scène d'ouverture :** Après 2 semaines d'opération, Onizuka a reçu ~80 alertes score > 60. Il en a rejeté 60%, visité 5 biens, et aucun n'était une vraie bonne affaire. Le taux de faux positifs est trop élevé.

**Rising Action :** Il ouvre Supabase et requête les biens rejetés avec leur raison. Pattern clair : les biens à Champigny score haut grâce au priceGap mais les prix DVF réels du quartier sont bien plus bas que la médiane communale MoteurImmo. Le scoring surestime le potentiel sur cette commune hétérogène.

**Climax :** Onizuka ajuste le bonus de localisation pour Champigny de +5 à +2, et augmente le poids de l'enrichissement DVF dans sa décision. Il modifie le code JavaScript du node de scoring dans n8n.

**Resolution :** La semaine suivante, les alertes Champigny sont moins nombreuses mais plus pertinentes. Le taux de faux positifs passe de 60% à 35%. Le scoring s'affine avec l'usage réel.

### Journey 4 : Le pipeline tombe en panne — Troubleshooting

**Scène d'ouverture :** Mercredi matin, Onizuka réalise qu'il n'a reçu aucune alerte depuis la veille 16h. Pas normal — même sans bonne affaire, il devrait recevoir des notifications "0 biens score > 60" ou au moins voir le pipeline tourner.

**Rising Action :** Il ouvre n8n et vérifie l'historique des exécutions. Le workflow a échoué à 16h30 hier avec une erreur 429 (rate limit) — un bug dans la boucle d'enrichissement DVF a envoyé trop de requêtes. Toutes les exécutions suivantes ont échoué en cascade.

**Climax :** Il identifie le problème : un bien avait un score de 61, juste au-dessus du seuil, mais l'appel DVF a timeout, n8n a réessayé en boucle et a consumé le rate limit. Il ajoute un retry avec backoff exponentiel et un catch d'erreur qui logge plutôt que de bloquer le pipeline.

**Resolution :** Le pipeline repart. Il a raté ~16h de polling, soit potentiellement 30 cycles. Il lance un polling de rattrapage sur la période manquée via `creationDateAfter`. Leçon apprise : ajouter une alerte Telegram "pipeline down" si aucune exécution réussie depuis 2h.

### Journey Requirements Summary

| Journey | Capacités révélées |
|---------|-------------------|
| **Success Path** | Polling fiable, scoring précis, fiche Telegram complète, enrichissement DVF, lien direct annonce |
| **Edge Case / Faux positif** | Marge nette dans la fiche, feedback loop (marquage rejeté + raison), données copro si disponibles |
| **Calibration scoring** | Requêtage Supabase, historique des rejets avec raisons, modification du scoring dans n8n, A/B comparaison avant/après |
| **Troubleshooting** | Monitoring des exécutions n8n, alertes pipeline down, gestion des erreurs API (retry + backoff), rattrapage polling manqué |

## Domain-Specific Requirements

### Contraintes API & Données

- **Rate limit MoteurImmo** : 300 requêtes/minute. Avec un polling toutes les 30 min + enrichissement, le risque de dépassement est faible mais doit être géré (backoff exponentiel si erreur 429)
- **Pagination** : max 10 000 annonces par requête. Utiliser les filtres de date (`creationDateAfter`, `lastChangeDateAfter`) pour rester sous cette limite
- **Fraîcheur des données** : nouvelles annonces toutes les 10 min côté MoteurImmo, balayage existant toutes les 24h (36h pour SeLoger). Le polling à 30 min est donc bien calibré — inutile de descendre en dessous
- **DVF** : décalage de 3-6 mois sur les transactions. Les prix de référence reflètent le marché d'il y a un trimestre, pas le marché du jour. À garder en tête pour les marchés en mouvement rapide
- **Webhook MoteurImmo** : nécessite une autorisation spéciale (formulaire de contact). Chaque annonce envoyée par webhook = 1 annonce facturée. Le webhook doit répondre en < 30s

### Contraintes Métier Immobilier

- **Réforme DPE 2026** : 850 000 logements reclassés (coefficient électricité 2,3 → 1,9). Un bien affiché DPE G peut en réalité être E après réforme — vérifier systématiquement avant de négocier sur la base du DPE affiché
- **`priceGap` par commune** : la médiane communale MoteurImmo est un indicateur grossier sur les communes hétérogènes (ex: Vitry mix pavillons/collectif). Le DVF corrige au niveau quartier mais avec un décalage temporel
- **Saisonnalité** : le marché immobilier IDF est plus actif au printemps (mars-juin). Le lancement en avril est bien cadencé

*Voir la section [Risk Mitigation Strategy](#risk-mitigation-strategy) dans Project Scoping pour l'analyse complète des risques.*

## Pipeline Automation — Spécifications Techniques

### Vue d'ensemble de l'architecture

```
┌─────────────┐     ┌──────────────┐     ┌──────────┐     ┌──────────┐     ┌──────────┐
│  n8n Cron   │────▶│ MoteurImmo   │────▶│ Scoring  │────▶│ DVF API  │────▶│ Telegram │
│  30 min     │     │ POST /ads    │     │ Code Node│     │ (si >60) │     │ Bot      │
│  pause 3-9h │     │ GET deletedAds│    │ JS       │     │          │     │          │
└─────────────┘     └──────────────┘     └──────────┘     └──────────┘     └──────────┘
                                               │                                │
                                               ▼                                ▼
                                         ┌──────────┐                    ┌──────────┐
                                         │ Supabase │                    │ Alerte   │
                                         │ PostgreSQL│                   │ "down"   │
                                         │ annonces +│                   │ si 0 exec│
                                         │ historique│                   │ depuis 2h│
                                         └──────────┘                    └──────────┘
```

### APIs consommées

| API | Méthode | Endpoint | Auth | Format | Rate Limit | Coût |
|-----|---------|----------|------|--------|------------|------|
| **MoteurImmo** | POST | `/api/ads` | apiKey dans body | JSON | 300 req/min | Plan Agent 39 EUR/mois |
| **MoteurImmo** | POST | `/api/deletedAds` | apiKey dans body | JSON | 300 req/min | Gratuit (non facturé) |
| **MoteurImmo** | GET | `/api/ad/{id}` | apiKey en param URL | JSON | 300 req/min | Facturé |
| **DVF** | GET | `api.cquest.org/dvf` | Aucune | JSON | Aucun | Gratuit |
| **Supabase** | REST | Via node n8n PostgreSQL | Connection string | SQL | Tier gratuit | Gratuit |
| **Telegram** | POST | Bot API | Bot token | JSON | 30 msg/s | Gratuit |

### Workflows n8n

#### Workflow 1 : Polling principal (toutes les 30 min, pause 3h-9h)

| Etape | Node n8n | Input | Output | Gestion d'erreur |
|-------|----------|-------|--------|-----------------|
| 1. Trigger | Cron | — | Déclenchement | Alerte Telegram si échec 2x consécutif |
| 2. Fetch annonces | HTTP Request | POST `/api/ads` avec filtres | Liste d'annonces JSON | Retry x3, backoff exponentiel, log erreur |
| 3. Dédoublonnage | Code Node | Annonces brutes | Annonces filtrées (exclure déjà vues via Supabase) | — |
| 4. Scoring | Code Node (JS) | Annonces filtrées | Annonces + score + priorité | — |
| 5. Upsert Supabase | PostgreSQL | Annonces scorées | Insert/update `annonces` + insert `historique_prix` | Retry x2 |
| 6. Filtre score > 60 | IF Node | Annonces scorées | Annonces qualifiées | — |
| 7. Enrichissement DVF | HTTP Request | GET DVF par adresse | Transactions récentes quartier | Fallback `priceStats` MoteurImmo si DVF down |
| 8. Calcul marge nette | Code Node | Annonce + DVF | Marge nette après tous frais | — |
| 9. Notification | Telegram Bot | Fiche formatée | Message envoyé | Retry x2 |

#### Workflow 2 : Détection retrait-republication (1x/jour, 10h)

| Etape | Node n8n | Input | Output |
|-------|----------|-------|--------|
| 1. Trigger | Cron quotidien | — | Déclenchement |
| 2. Fetch deletedAds | HTTP Request | POST `/api/deletedAds` zone 94 | Annonces retirées |
| 3. Croisement | PostgreSQL | deletedAds vs `annonces` connues | Biens retirés identifiés |
| 4. Flag | PostgreSQL | Update statut | Marquage "retiré" dans `annonces` |
| 5. Surveillance | — | Si même bien réapparaît au prochain polling | Bonus scoring "republication" |

#### Workflow 3 : Health check (toutes les 2h)

| Etape | Node n8n | Input | Output |
|-------|----------|-------|--------|
| 1. Trigger | Cron 2h | — | Déclenchement |
| 2. Check | PostgreSQL | Dernière exécution réussie du workflow 1 | Timestamp |
| 3. Alerte si down | IF + Telegram | Si > 2h depuis dernière exécution | "Pipeline down depuis {durée}" |

### Schéma de données Supabase

#### Table `annonces`

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | UUID | PK auto-générée |
| `moteurimmo_id` | VARCHAR UNIQUE | ID unique MoteurImmo (dédoublonnage) |
| `titre` | TEXT | Titre de l'annonce |
| `prix` | INTEGER | Prix affiché en EUR |
| `surface` | REAL | Surface en m² |
| `prix_m2` | REAL | Prix au m² |
| `commune` | VARCHAR | Commune |
| `code_postal` | VARCHAR | Code postal |
| `adresse` | TEXT | Adresse si disponible |
| `nb_pieces` | INTEGER | Nombre de pièces |
| `dpe` | CHAR(1) | Classe DPE (A-G) |
| `etage` | INTEGER | Etage |
| `price_gap` | REAL | priceGap MoteurImmo |
| `price_drop` | REAL | Baisse de prix |
| `prix_median_commune` | REAL | medianPrice MoteurImmo |
| `score` | INTEGER | Score calculé (0-100) |
| `priorite` | VARCHAR | URGENT / A_ETUDIER / SURVEILLER / IGNORER |
| `marge_nette_estimee` | INTEGER | Marge nette après tous frais (EUR) |
| `url` | TEXT | Lien vers l'annonce |
| `publisher_type` | VARCHAR | pro / individual |
| `publisher_name` | VARCHAR | Nom agence ou "Particulier" |
| `publisher_phone` | VARCHAR | Téléphone |
| `statut` | VARCHAR | ACTIF / RETIRE / REJETE / VISITE / OFFRE |
| `raison_rejet` | TEXT | Raison si rejeté (pour calibration) |
| `created_at` | TIMESTAMP | Date première vue |
| `updated_at` | TIMESTAMP | Dernière mise à jour |

#### Table `historique_prix`

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | UUID | PK auto-générée |
| `annonce_id` | UUID FK | Référence vers `annonces` |
| `prix` | INTEGER | Prix à cette date |
| `score` | INTEGER | Score à cette date |
| `price_gap` | REAL | priceGap à cette date |
| `snapshot_date` | TIMESTAMP | Date du snapshot |

### Fiche Telegram — Format

```
⭐⭐⭐ SCORE: 82/100 — A ETUDIER ⭐⭐⭐

T2 38m² — Vitry-sur-Seine (94400)
128 000 EUR | 3 368 EUR/m² | DPE G
Étage 3 | 2 pièces

📊 Marché commune :
  Médiane : 4 275 EUR/m²
  Écart : -22%
  Baisse récente : -8%

💰 Estimation marge nette :
  Prix revente estimé (DVF) : 195 000 EUR
  Frais notaire : -10 200 EUR
  Réno estimée (38m² × 1200 EUR) : -45 600 EUR
  Frais agence revente : -7 800 EUR
  Marge nette avant impôt : +3 400 EUR
  (RP = exonéré | non-RP = -1 230 EUR impôt)

👤 Particulier | 06 XX XX XX XX

🔗 [Voir l'annonce](url)
```

### Sécurité

- Clé API MoteurImmo stockée en variable d'environnement n8n (credential), jamais en dur
- Bot token Telegram en credential n8n
- Connection string Supabase en credential n8n
- n8n self-hosted : accès protégé (auth basique ou reverse proxy)

## Project Scoping & Phased Development

### MVP Strategy & Philosophy

**Approche MVP :** Problem-solving MVP — livrer le minimum qui résout le problème de sourcing et permet de trouver un bien d'ici fin avril 2026. Pas de perfectionnement du scoring ni de dashboard : l'outil doit tourner et envoyer des alertes exploitables.

**Ressources :** Solo developer (Onizuka), n8n no-code/low-code. Pas d'équipe, pas de budget dev externe. Tout doit être réalisable seul en 2 semaines.

**Philosophie :** Ce qui peut être fait manuellement au début n'a pas besoin d'être automatisé dans le MVP. Le scoring sera calibré manuellement. Le feedback sur les biens rejetés sera saisi à la main dans Supabase. Le calcul de marge est une estimation, pas un outil financier certifié.

### MVP Feature Set (Phase 1 — semaines 1-2)

**Core User Journeys supportés :**
- Journey 1 (Success Path) : entièrement couvert
- Journey 2 (Faux positif) : partiellement couvert (fiche avec marge, mais feedback manuel dans Supabase)
- Journey 4 (Troubleshooting) : health check basique

**Must-Have :**

| Capacité | Justification |
|----------|---------------|
| Polling MoteurImmo toutes les 30 min | Sans ça, pas de sourcing automatisé |
| Scoring 5 critères pondérés | Sans ça, toutes les annonces arrivent en vrac |
| Enrichissement DVF (score > 60) | Sans ça, la marge est une estimation grossière |
| Calcul marge nette dans la fiche | Sans ça, la décision rapide est impossible |
| Alerte Telegram avec fiche complète | Sans ça, pas de notification actionnable |
| Supabase avec dédoublonnage | Sans ça, doublons et pas d'historique |
| Détection retrait-republication (deletedAds) | Signal de motivation vendeur fort, endpoint gratuit |
| Pause nocturne 3h-9h | Qualité de vie |

**Nice-to-Have MVP (si le temps le permet) :**

| Capacité | Peut attendre ? |
|----------|----------------|
| Health check workflow 3 | Oui — vérification manuelle de n8n au début |
| Historique prix dans la fiche Telegram | Oui — consultable directement dans Supabase |
| Alerte "pipeline down" | Oui — vérification manuelle 2x/jour au début |

### Post-MVP Features

**Phase 2 (mois 2-3) :**
- Pipeline relation agences (`/api/publishers`)
- Alertes webhook temps réel (demande d'autorisation MoteurImmo)
- Affinement scoring basé sur données de visites réelles
- Dashboard analytique Supabase (tendances par quartier)
- Health check automatisé + alerte pipeline down

**Phase 3 (futur) :**
- Réplication sur d'autres zones géographiques
- Exploitation dataset historique pour identifier les patterns de marché
- Automatisation du feedback (boutons inline Telegram pour marquer GO/REJETE)

### Risk Mitigation Strategy

**Risques techniques :**

| Risque | Probabilité | Impact | Mitigation |
|--------|------------|--------|------------|
| API MoteurImmo down | Faible | Haut (0 sourcing) | Retry + alerte, sourcing manuel en backup sur LeBonCoin/PAP |
| DVF indisponible | Moyenne | Moyen | Fallback sur `priceStats` MoteurImmo |
| n8n self-hosted instable | Moyenne | Haut | Monitoring basique, redémarrage auto (systemd), envisager n8n cloud si trop de problèmes |
| Scoring mal calibré | Haute (au début) | Moyen | Calibration manuelle sur 20-30 annonces, ajustement continu |

**Risques marché :**

| Risque | Mitigation |
|--------|------------|
| Pas de bonne affaire trouvée en 1 mois | Élargir les zones ou remonter le budget max. Le pipeline continue de tourner |
| Marché remonte avant d'acheter | La fenêtre Vitry -7% peut se fermer. Urgence relative — mieux vaut un bon bien vite qu'un bien parfait jamais |
| Trop d'alertes (fatigue) | Monter le seuil de score de 60 à 70. Réduire les zones |

**Risques données & infrastructure :**

| Risque | Probabilité | Impact | Mitigation |
|--------|------------|--------|------------|
| Clé API MoteurImmo compromise | Faible | Moyen | Credentials n8n, jamais en dur dans le workflow |
| Supabase tier gratuit saturé | Moyenne (après 3+ mois) | Moyen | Monitoring volume (50k lignes max), purger annonces score < 40 de plus de 3 mois |
| Pipeline down non détecté | Moyenne | Haut | Alerte Telegram si 0 exécution réussie depuis 2h |

**Risques ressources :**

| Risque | Mitigation |
|--------|------------|
| Pas le temps de finir le MVP en 2 semaines | Prioriser : workflow 1 (polling + scoring + Telegram) d'abord, DVF et Supabase ensuite |
| n8n trop complexe pour un workflow complet | Découper en workflows simples (1 par tâche), tester chaque node individuellement |

## Functional Requirements

### Collecte d'annonces

- **FR1** : Le système peut récupérer automatiquement les annonces de vente (appartements, maisons) depuis l'API MoteurImmo toutes les 30 minutes
- **FR2** : Le système peut suspendre la collecte entre 3h et 9h du matin
- **FR3** : Le système peut filtrer les annonces par zones géographiques configurées (départements, codes INSEE)
- **FR4** : Le système peut filtrer les annonces par type de bien (appartement, maison), catégorie de transaction (vente) et prix maximum
- **FR5** : Le système peut dédoublonner les annonces en se basant sur l'identifiant unique MoteurImmo

### Scoring

- **FR6** : Le système peut calculer un score de 0 à 100 pour chaque annonce basé sur 5 critères pondérés (prix sous marché, baisse de prix, motivation vendeur, potentiel travaux, localisation)
- **FR7** : Le système peut classer chaque annonce en priorité (URGENT > 80, A_ETUDIER 60-80, SURVEILLER 40-60, IGNORER < 40)
- **FR8** : L'utilisateur peut modifier les poids des critères de scoring dans le code du workflow n8n
- **FR9** : L'utilisateur peut modifier les bonus de localisation par commune dans le code du workflow n8n

### Détection de signaux vendeurs

- **FR10** : Le système peut récupérer quotidiennement les annonces retirées du marché via `/api/deletedAds`
- **FR11** : Le système peut identifier les annonces qui ont été retirées puis republiées (retrait-republication)
- **FR12** : Le système peut appliquer un bonus de score aux annonces dont le vendeur montre des signaux de motivation (republication, baisses multiples, ancienneté > 3 mois)

### Enrichissement et calcul de marge

- **FR13** : Le système peut enrichir les annonces score > 60 avec les données de transactions réelles DVF par adresse
- **FR14** : Le système peut calculer une estimation de marge nette incluant : frais de notaire (~8%), coût de rénovation estimé (surface × coût/m²), frais d'agence revente (~4%), et fiscalité (0% RP ou 36,2% non-RP)
- **FR15** : Le système peut basculer sur les données `priceStats` MoteurImmo si l'API DVF est indisponible, avec mention explicite du fallback

### Notification

- **FR16** : Le système peut envoyer une fiche résumée par Telegram pour chaque annonce avec un score > 60
- **FR17** : La fiche Telegram contient : score, priorité, prix, surface, prix/m², DPE, écart marché, baisse de prix, estimation marge nette, type de vendeur (pro/particulier), coordonnées, lien vers l'annonce
- **FR18** : Le système peut formater visuellement la fiche Telegram avec des indicateurs de priorité différenciés

### Stockage et historique

- **FR19** : Le système peut stocker chaque annonce dans Supabase avec toutes ses données (prix, score, localisation, vendeur, statut)
- **FR20** : Le système peut enregistrer un snapshot de prix et score à chaque polling pour constituer un historique par annonce
- **FR21** : L'utilisateur peut marquer une annonce comme REJETEE avec une raison libre dans Supabase
- **FR22** : L'utilisateur peut changer le statut d'une annonce (ACTIF, RETIRE, REJETE, VISITE, OFFRE) dans Supabase
- **FR23** : Le système peut requêter les annonces par statut, commune, score, date pour analyse

### Monitoring et résilience

- **FR24** : Le système peut gérer les erreurs API avec retry et backoff exponentiel sans bloquer le pipeline
- **FR25** : Le système peut loguer les erreurs d'exécution pour diagnostic
- **FR26** : Le système peut rattraper les annonces manquées après une panne via un filtre `creationDateAfter`

## Non-Functional Requirements

### Fiabilité

- **NFR1** : Le pipeline de polling doit s'exécuter avec succès dans > 95% des cycles planifiés (max 1 échec sur 20 cycles consécutifs)
- **NFR2** : En cas d'erreur API (MoteurImmo ou DVF), le pipeline doit continuer à traiter les annonces restantes sans bloquer l'ensemble du cycle
- **NFR3** : Après une panne, le pipeline doit pouvoir rattraper les annonces manquées sans intervention manuelle autre que le relancement du workflow

### Performance

- **NFR4** : Un cycle complet de polling (fetch + scoring + enrichissement DVF + notification) doit se terminer en < 5 minutes pour ne pas chevaucher le cycle suivant
- **NFR5** : La notification Telegram doit arriver dans les 30 secondes suivant le scoring d'un bien qualifié (score > 60)

### Intégration

- **NFR6** : Le système doit rester sous la limite de 300 requêtes/minute de l'API MoteurImmo en toutes circonstances, y compris lors d'un rattrapage après panne
- **NFR7** : Le système doit gérer gracieusement les erreurs HTTP 429 (rate limit), 500 (serveur), et timeout avec retry et backoff exponentiel
- **NFR8** : Les credentials (clé API MoteurImmo, bot token Telegram, connection string Supabase) doivent être stockées dans le gestionnaire de credentials n8n, jamais en dur dans les workflows

### Données

- **NFR9** : Aucune annonce en double dans Supabase — le dédoublonnage par `moteurimmo_id` doit être garanti par une contrainte UNIQUE en base
- **NFR10** : L'historique de prix doit conserver tous les snapshots sans purge automatique pendant les 6 premiers mois d'opération
- **NFR11** : La base Supabase doit rester sous 80% de la capacité du tier gratuit (40k lignes sur 50k max), avec alerte si dépassement

### Maintenabilité

- **NFR12** : Les workflows n8n doivent être découpés par responsabilité (1 workflow = 1 tâche) pour faciliter le debugging et la modification
- **NFR13** : Les paramètres de configuration (zones géographiques, prix max, seuils de score, coût réno/m²) doivent être centralisés et modifiables sans toucher à la logique de scoring
