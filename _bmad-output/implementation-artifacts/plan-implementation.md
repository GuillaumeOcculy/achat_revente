# Plan d'implémentation — Pipeline Sourcing Achat-Revente

**Objectif :** Pipeline opérationnel qui envoie des alertes Telegram pertinentes
**Deadline :** Fin avril 2026
**Référence :** PRD `planning-artifacts/prd.md`

---

## Prérequis (avant de coder)

- [ ] Souscrire plan Agent MoteurImmo (39 EUR/mois) et récupérer la clé API
- [ ] Créer un bot Telegram via @BotFather, récupérer le token + chat ID
- [ ] Créer un projet Supabase (tier gratuit), récupérer la connection string
- [ ] n8n self-hosted opérationnel et accessible

---

## Étape 1 : Base de données Supabase

**Durée estimée : 30 min**

- [ ] Créer la table `annonces` (schéma complet dans le PRD)
- [ ] Créer la table `historique_prix` avec FK vers `annonces`
- [ ] Ajouter la contrainte UNIQUE sur `moteurimmo_id`
- [ ] Tester la connexion depuis n8n (node PostgreSQL)

## Étape 2 : Workflow 1 — Polling + Scoring + Telegram

**Durée estimée : 1 jour | C'est le coeur du système**

### 2a. Polling MoteurImmo
- [ ] Cron toutes les 30 min, pause 3h-9h
- [ ] HTTP Request POST `/api/ads` avec les filtres du PRD (zones 94 + Bagneux 92 + tout Paris, priceMax 250k, exclusion viagers/nue-propriété/loués)
- [ ] Tester : vérifier qu'on reçoit des annonces JSON

### 2b. Dédoublonnage
- [ ] Code Node : pour chaque annonce, vérifier si `moteurimmo_id` existe déjà dans Supabase
- [ ] Ne garder que les nouvelles annonces

### 2c. Scoring
- [ ] Code Node JS : implémenter la formule de scoring (5 critères pondérés)
- [ ] Prix sous marché (35%) via `priceGap`
- [ ] Baisse de prix (20%) via `priceDrop`
- [ ] Motivation vendeur (20%) via ancienneté + `lastPublicationDate` + `history`
- [ ] Potentiel travaux (15%) via `energyGrade` + `hasWorksRequired`
- [ ] Localisation (10%) via bonus par commune
- [ ] Classifier en priorité (URGENT/A_ETUDIER/SURVEILLER/IGNORER)

### 2d. Stockage Supabase
- [ ] Upsert dans `annonces` (insert si nouveau, update si existant)
- [ ] Insert dans `historique_prix` (snapshot à chaque polling)

### 2e. Enrichissement DVF (score > 60 uniquement)
- [ ] IF Node : filtrer score > 60
- [ ] HTTP Request GET `api.cquest.org/dvf` avec adresse/commune
- [ ] Code Node : calculer marge nette (prix revente DVF - frais notaire - réno - agence - fiscalité)
- [ ] Fallback sur `priceStats.medianPrice` si DVF down

### 2f. Notification Telegram
- [ ] Telegram Bot Node : fiche formatée (format défini dans le PRD)
- [ ] Inclure : score, prix, surface, DPE, écart marché, marge nette, lien, contact

### 2g. Gestion d'erreurs
- [ ] Retry x3 + backoff sur les HTTP Request
- [ ] Error handler : loguer l'erreur et continuer (ne pas bloquer le pipeline)

**Milestone : quand cette étape est finie, le pipeline tourne et envoie des alertes.**

## Étape 3 : Workflow 2 — Détection retrait-republication

**Durée estimée : 2h**

- [ ] Cron quotidien à 10h
- [ ] HTTP Request POST `/api/deletedAds` zone 94
- [ ] Croiser avec `annonces` connues dans Supabase → marquer statut "RETIRE"
- [ ] Au prochain polling, si un bien "RETIRE" réapparaît → bonus scoring "republication"

## Étape 4 : Calibration initiale

**Durée estimée : 2h**

- [ ] Laisser tourner le pipeline 24-48h
- [ ] Analyser les 20-30 premières alertes manuellement
- [ ] Ajuster les poids du scoring si trop de faux positifs
- [ ] Ajuster les bonus de localisation par commune si nécessaire
- [ ] Vérifier que la marge nette DVF est cohérente avec la réalité

## Étape 5 (optionnel) : Health check

**Durée estimée : 30 min**

- [ ] Workflow 3 : cron toutes les 2h
- [ ] Vérifier la dernière exécution réussie du workflow 1
- [ ] Si > 2h sans succès → alerte Telegram "pipeline down"

---

## Ordre de priorité si le temps manque

1. **Étape 2a-2c-2f** (polling + scoring + Telegram) — le strict minimum qui apporte de la valeur
2. **Étape 2d** (Supabase) — stockage et dédoublonnage
3. **Étape 2e** (DVF + marge nette) — enrichissement
4. **Étape 3** (deletedAds) — signal vendeur
5. **Étape 4** (calibration) — affinage
6. **Étape 5** (health check) — monitoring
