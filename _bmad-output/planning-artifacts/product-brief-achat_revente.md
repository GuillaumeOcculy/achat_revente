---
title: "Product Brief: Sourcing Automatisé Achat-Revente"
status: "complete"
created: "2026-03-31"
updated: "2026-03-31"
inputs:
  - technical-api-moteurimmo-sourcing-achat-revente-research-2026-03-31.md
  - domain-achat-revente-particulier-research-2026-03-30.md
  - market-quartiers-biens-cibles-94-paris-research-2026-03-30.md
  - market-quartiers-agreables-idf-paris-research-2026-03-31.md
  - sourcing-system.md
---

# Product Brief : Sourcing Automatisé Achat-Revente IDF

## Résumé exécutif

Un investisseur particulier qui cherche des bonnes affaires immobilières en Île-de-France passe aujourd'hui des heures chaque jour à éplucher manuellement LeBonCoin, SeLoger, PAP et Bien'ici. Il compare les prix au m² sur MeilleursAgents, vérifie les transactions DVF, évalue le DPE, calcule la marge potentielle — le tout dans sa tête ou sur un tableur. Pendant ce temps, les biens les plus intéressants partent en quelques heures.

Ce projet construit un **pipeline de sourcing automatisé** qui agrège 56+ plateformes immobilières via l'API MoteurImmo, score chaque annonce selon des critères d'achat-revente (prix sous marché, motivation vendeur, potentiel travaux, localisation), enrichit les résultats avec les données DVF de transactions réelles, et envoie des alertes Telegram instantanées pour les meilleures opportunités. Le tout orchestré par n8n, pour un coût de 39 EUR/mois.

L'objectif est simple : **ne plus jamais rater une bonne affaire** et trouver un bien à acheter d'ici fin avril 2026.

## Le problème

Le sourcing immobilier pour l'achat-revente en particulier est un processus manuel, chronophage et peu fiable :

- **Fragmentation des sources** : les annonces sont dispersées sur des dizaines de plateformes. Configurer des alertes sur chacune ne couvre qu'une fraction du marché, avec des doublons et sans scoring.
- **Réactivité insuffisante** : les passoires thermiques bien placées à moins de 160k EUR partent vite. Un investisseur qui consulte ses alertes email 2 fois par jour rate systématiquement les meilleures affaires.
- **Évaluation manuelle coûteuse en temps** : pour chaque annonce, il faut croiser le prix/m² avec les références du quartier, vérifier le DPE, estimer le potentiel de marge après réno et frais — un calcul qui prend 5 à 10 minutes par bien, pour des dizaines d'annonces par jour.
- **Absence de données de référence fiables** : MeilleursAgents n'a pas d'API publique. Les prix affichés ne reflètent pas les transactions réelles. Sans DVF, l'investisseur travaille à l'aveugle sur le prix de revente.

Le résultat : des heures perdues, des opportunités ratées, et des décisions basées sur l'intuition plutôt que sur les données.

## La solution

Un pipeline automatisé en 5 étapes, orchestré par n8n :

**1. Collecte** — Polling toutes les 30 minutes via l'API MoteurImmo (56+ plateformes agrégées, dédoublonnées), avec pause nocturne de 3h à 9h. Filtres pré-configurés : vente, appartements/maisons, zones 94 + Bagneux (92) + tout Paris, prix max 250k EUR. Exclusion automatique : viagers, nue-propriété, biens loués/occupés.

**2. Détection de signaux vendeurs** — Croisement avec l'endpoint `/api/deletedAds` (gratuit) pour identifier les annonces retirées puis republiées : signal fort de motivation vendeur, plus fiable que l'ancienneté seule.

**3. Scoring** — Chaque annonce reçoit un score sur 100 basé sur 5 critères pondérés :
- Prix sous le marché via `priceGap` (35%)
- Baisse de prix récente (20%)
- Motivation vendeur : ancienneté, republication, baisses multiples, retrait-republication (20%)
- Potentiel travaux : DPE F/G, travaux à prévoir (15%)
- Localisation : proximité GPE L15, quartiers en mutation (10%)

**Note :** Le `priceGap` de MoteurImmo est calculé par commune, pas par quartier. Il sert de premier filtre, mais la validation fine se fait via DVF à l'étape suivante. Les poids du scoring seront calibrés manuellement sur 20-30 annonces réelles au démarrage.

**4. Enrichissement** — Les biens avec un score > 60 sont enrichis avec les données DVF (transactions réelles par adresse) pour valider le prix de revente estimé et calculer la **marge nette réelle** incluant : frais de notaire (~8%), coût de réno estimé, intérêts de crédit, frais d'agence revente (~4%), et fiscalité (36,2% si non RP, 0% si RP).

**5. Notification** — Alertes Telegram avec fiche résumée : prix, surface, prix/m², DPE, écart marché, baisse éventuelle, score, **estimation marge nette après frais**, lien direct vers l'annonce, coordonnées du vendeur/agent.

**Stockage** — Base de données Supabase (PostgreSQL, tier gratuit) avec historique complet : table `annonces` (données du bien, score, statut) + table `historique_prix` (évolution prix/score dans le temps). Ce schéma permet de calibrer le scoring après quelques semaines d'opération et d'identifier les tendances par quartier.

## Ce qui rend cet outil différent

- **Couverture exhaustive** : 56+ plateformes en une seule requête, là où les alertes manuelles couvrent 3-4 sites au mieux.
- **Scoring objectif et calibré** : les critères sont spécifiquement conçus pour l'achat-revente (pas un filtre générique). Le `priceGap` natif de MoteurImmo — écart entre le prix du bien et la médiane communale — est un signal que les alertes classiques n'offrent pas.
- **Marge nette réelle, pas brute** : l'enrichissement DVF + calcul de tous les frais (notaire, réno, portage, fiscalité) donne une estimation fiable de la rentabilité réelle de chaque opération, directement dans la fiche Telegram.
- **Capitalisation dans le temps** : l'historique en base de données permet de calibrer le scoring, identifier les quartiers les plus dynamiques, et détecter les patterns de baisse de prix.
- **Coût minimal** : 39 EUR/mois (plan Agent MoteurImmo) + n8n self-hosted (gratuit) + DVF (gratuit) + Supabase (gratuit). Pas de développement lourd — tout est du no-code/low-code.

## Utilisateur cible

**Profil unique** : moi-même — investisseur particulier en achat-revente, CDI 3 200 EUR/mois, budget total 250k EUR (achat + frais + réno), basé à Vitry-sur-Seine (94), non véhiculé (accès ponctuel à un véhicule pour les visites excentrées). Stratégie RP tournante ciblant les T2 30-50m² passoires thermiques DPE F/G.

**Besoin principal** : recevoir en quasi temps réel les annonces qui correspondent à mes critères d'investissement, pré-scorées et enrichies avec la marge nette estimée, pour pouvoir réagir dans l'heure sur les meilleures affaires.

**Moment "aha"** : recevoir une alerte Telegram avec un bien scoré à 75+, vérifier la fiche en 30 secondes, et appeler le vendeur — le tout moins de 30 minutes après la publication de l'annonce.

## Critères de succès

| Critère | Cible |
|---------|-------|
| Alertes pertinentes (score > 60) reçues par jour | 3-10 |
| Faux positifs (alertes score > 60 mais non pertinentes après analyse) | < 30% |
| Délai entre publication d'une annonce et réception de l'alerte | < 30 min |
| Temps d'évaluation d'une opportunité (lecture fiche Telegram) | < 1 min |
| Bien identifié et offre déposée | D'ici fin avril 2026 |

## Périmètre

### V1 (MVP — semaines 1-2)

- Pipeline n8n : polling API MoteurImmo toutes les 30 min (pause 3h-9h)
- Détection annonces retirées-republiées via `/api/deletedAds`
- Node de scoring JavaScript (5 critères pondérés)
- Enrichissement DVF pour les biens score > 60, avec calcul de marge nette (frais notaire + réno + portage + fiscalité)
- Alertes Telegram avec fiche formatée incluant marge nette estimée
- Base Supabase avec tables `annonces` + `historique_prix`
- Zones : département 94 + Bagneux (92) + tout Paris (20 arrondissements)
- Exclusion automatique : viagers, nue-propriété, biens loués/occupés
- Calibration manuelle du scoring sur 20-30 annonces réelles

### V2 (optimisation — mois 2-3)

- Pipeline "relation agences" via `/api/publishers` (identification des agences actives, tracking du stock)
- Alertes webhook temps réel (si autorisation MoteurImmo obtenue)
- Affinement des poids du scoring selon les visites et résultats réels
- Dashboard de suivi et tendances de marché (exploitant l'historique Supabase)

### Hors scope

- Interface web ou application mobile (Telegram suffit)
- Multi-utilisateur ou SaaS
- Prédiction de prix par machine learning
- Intégration avec des outils de gestion de travaux

## Vision

Si l'outil fonctionne bien sur la première opération, il devient le socle permanent de mon activité d'investissement : un radar immobilier personnel qui tourne en continu, s'affine avec chaque opération grâce aux données historiques accumulées, et me donne un avantage concurrentiel systématique sur le sourcing — là où la plupart des investisseurs particuliers opèrent encore manuellement.
