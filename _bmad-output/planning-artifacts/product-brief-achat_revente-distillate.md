---
title: "Product Brief Distillate: achat_revente"
type: llm-distillate
source: "product-brief-achat_revente.md"
created: "2026-03-31"
purpose: "Token-efficient context for downstream PRD creation"
---

# Distillat — Sourcing Automatisé Achat-Revente IDF

## Contexte investisseur

- Budget total 250k EUR (achat + frais notaire ~8% + réno + portage)
- CDI 3 200 EUR/mois, capacité emprunt ~150-210k EUR selon durée
- Basé Vitry-sur-Seine (94), non véhiculé (accès ponctuel voiture du père)
- Possède déjà une société MDB — risque de requalification élevé si flip pur en particulier
- Stratégie choisie : RP tournante (acheter, rénover, habiter 12-18 mois, revendre exonéré 0% PV)
- Cible : T2 30-50m², passoire thermique DPE F/G, prix achat < 160k EUR
- Objectif : trouver un bien d'ici fin avril 2026

## Décisions techniques prises

- **Orchestration** : n8n (self-hosted, gratuit)
- **Source de données** : API MoteurImmo, plan Agent 39 EUR/mois, 3 mois
- **Base de données** : Supabase (PostgreSQL, tier gratuit) — choisi pour le support des relations (historique prix) et les requêtes analytiques
- **Notifications** : Telegram (bot)
- **Enrichissement prix** : API DVF (data.gouv.fr, gratuit) — transactions réelles par adresse
- **Pas d'interface web/mobile** : Telegram suffit pour la V1

## Schéma de données requis

- Table `annonces` : données du bien (id MoteurImmo, prix, surface, DPE, commune, score, statut, lien, coordonnées vendeur/agent, date première vue, date dernière vue)
- Table `historique_prix` : snapshots prix/score par annonce dans le temps (permet calibration scoring + détection tendances)
- Relation : une annonce a N entrées d'historique

## Spécifications du scoring

- **Prix sous marché** (35%) : basé sur `priceGap` MoteurImmo (écart vs médiane communale). Attention : granularité commune, pas quartier — DVF affine ensuite
- **Baisse de prix** (20%) : champ `priceDrop` (0 à 0.9)
- **Motivation vendeur** (20%) : ancienneté annonce, republication (`lastPublicationDate`), historique baisses multiples, détection retrait-republication via `/api/deletedAds`
- **Potentiel travaux** (15%) : option `hasWorksRequired`, `energyGrade` E/F/G, `constructionYear` < 1970
- **Localisation** (10%) : bonus par commune selon dynamique marché et GPE L15
- Seuils : > 80 URGENT, 60-80 A ETUDIER, 40-60 SURVEILLER, < 40 IGNORER
- Calibration manuelle prévue sur 20-30 annonces réelles au démarrage

## Calcul marge nette dans la fiche Telegram

La fiche doit inclure une estimation de marge nette intégrant :
- Frais de notaire (~8% du prix d'achat)
- Coût de réno estimé (basé sur surface x coût/m² par type de réno)
- Intérêts de crédit (si emprunt, estimés sur la durée de portage)
- Frais d'agence revente (~4%)
- Fiscalité : 36,2% si non RP, 0% si RP
- Prix de revente basé sur DVF (transactions réelles quartier) ou à défaut `priceStats.medianPrice` MoteurImmo

## Pipeline n8n — spécifications

- **Polling** : POST `/api/ads` toutes les 30 min, pause 3h-9h
- **deletedAds** : POST `/api/deletedAds` 1x/jour, croiser avec annonces connues pour détecter retrait-republication
- **Enrichissement DVF** : uniquement pour score > 60 (économie de requêtes)
- **Rate limit** : 300 req/min — polling 30 min avec 200-500 annonces = largement dans les limites
- **Webhook** (V2) : nécessite autorisation spéciale MoteurImmo via formulaire de contact. Chaque annonce webhook = 1 annonce facturée. Le webhook doit répondre en < 30s

## Zones géographiques configurées

- Département 94 entier (Vitry, Ivry, Champigny, Choisy, Cachan, Arcueil, Villejuif, Kremlin-Bicêtre, Joinville, Nogent, Fontenay, Maisons-Alfort...)
- 92 : Bagneux (code INSEE 92007)
- 93 : Pantin (93055), Montreuil (93048), Le Pré-Saint-Gervais (93059), Les Lilas (93045)
- Paris : 13e (75113), 18e (75118), 19e (75119), 20e (75120) — studios opportunistes uniquement (T2 hors budget à Paris)

## Communes prioritaires (sourcing-system.md)

- **Priorité 1** (budget confortable, T2 40m² passoire < 140k EUR) : Vitry, Champigny, Choisy, Ivry
- **Priorité 2** (budget serré, T2 35m² < 160k EUR) : Bagneux, Cachan, Arcueil, Villejuif, Pantin, Montreuil, Kremlin-Bicêtre
- **Priorité 3** (opportuniste) : Le Pré-Saint-Gervais, Les Lilas, Joinville, Nogent, Fontenay, Maisons-Alfort
- Micro-quartiers à éviter documentés pour chaque commune (cités, grands ensembles)

## Points d'attention issus des revues

- Le `priceGap` est une médiane communale — peut être trompeur sur des communes hétérogènes comme Vitry (mix pavillon/collectif). DVF sert de correctif
- Le scoring "motivation vendeur" détecte surtout les biens qui traînent, pas les sous-cotés qui partent vite — les biens les plus intéressants n'ont aucun de ces signaux. Le polling fréquent (30 min) compense partiellement
- Réforme DPE 2026 : 850 000 logements reclassés (coefficient électricité 2,3 vers 1,9) — vérifier si le bien ciblé reste F/G après réforme avant de négocier
- Banques scrutent davantage les dossiers sur passoires F/G
- Coûts réno en hausse +10-15% sur 2 ans, toujours budgéter +15% d'imprévus

## Idées rejetées / reportées

- **Interface web/mobile** : rejeté, Telegram suffit pour un utilisateur unique
- **Machine learning pour prédiction prix** : rejeté, trop complexe pour le volume de données disponible
- **Multi-utilisateur / SaaS** : hors scope, outil personnel
- **Filtre dur sur distance transport** : non retenu car accès ponctuel véhicule possible
- **Pipeline relation agences** (`/api/publishers`) : reporté en V2
- **Webhooks temps réel** : reporté en V2 (nécessite autorisation spéciale MoteurImmo)

## Questions ouvertes

- Quel coût/m² de réno utiliser par défaut dans le calcul de marge ? Fourchette 1 000-1 500 EUR/m² dans la recherche, à affiner selon type de travaux
- n8n self-hosted ou n8n cloud ? Impact sur la fiabilité du cron et la maintenance
- Format exact de la fiche Telegram : quels champs afficher, dans quel ordre ?
- Seuil de score pour notification : 60 est-il trop bas (trop de bruit) ou trop haut (rater des opportunités) ?
