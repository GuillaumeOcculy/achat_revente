---
stepsCompleted: [1, 2, 3, 4, 5]
inputDocuments: [moteur_immo_doc.pdf]
workflowType: 'research'
lastStep: 5
research_type: 'technical'
research_topic: 'API MoteurImmo pour sourcing automatisé achat-revente immobilier'
research_goals: 'Exploiter l API MoteurImmo + n8n pour détecter automatiquement les bonnes affaires en achat-revente sur Paris/94, coupler avec données de prix marché (MeilleursAgents ou alternatives)'
user_name: 'Onizuka'
date: '2026-03-31'
web_research_enabled: true
source_verification: true
---

# Recherche technique : API MoteurImmo pour sourcing achat-revente

**Date :** 2026-03-31
**Auteur :** Onizuka
**Type :** Recherche technique
**Contexte :** Budget 250k EUR, zones Paris/94, plan Agent MoteurImmo (39 EUR/mois, 3 mois)

---

## 1. Vue d'ensemble de l'API MoteurImmo

### 1.1 Caractéristiques techniques

| Paramètre | Valeur |
|---|---|
| **Base URL** | `https://moteurimmo.fr/api/` |
| **Format** | REST API, JSON |
| **Auth** | Clé API unique (param `apiKey` en URL pour GET, dans le body pour POST/PUT) |
| **Rate limit** | 300 requêtes/minute (blocage IP si dépassé) |
| **Pagination** | Max 10 000 annonces (utiliser les filtres de date pour contourner) |
| **Max par page** | 1 000 annonces (`maxLength`) |
| **Taille body POST** | Max 100 Ko |
| **Fraîcheur données** | Nouvelles annonces toutes les 10 min, balayage existant toutes les 24h (36h pour SeLoger) |
| **Conservation** | Annonces valides = illimitée, retirées = 6 mois, expirées = 1 an |

### 1.2 Endpoints disponibles

| Endpoint | Méthode | Usage pour achat-revente | Facturé |
|---|---|---|---|
| `/api/ads` | POST | Recherche d'annonces avec filtres | Oui |
| `/api/ad/{id}` | GET | Détail complet d'une annonce | Oui |
| `/api/deletedAds` | POST | Annonces retirées (vendues rapidement = quartier dynamique) | Non |
| `/api/mergedAds` | POST | Nettoyage des doublons fusionnés | Non |
| `/api/publishers` | POST | Recherche d'annonceurs (agences, particuliers) | Non |
| `/api/alert` | PUT | Créer une alerte webhook/email | Oui (1 alerte = 1 annonce) |
| `/api/alert/{id}` | GET | Récupérer une alerte | Non |
| `/api/alert/{id}/disable` | POST | Désactiver une alerte | Non |
| `/api/alert/{id}` | DELETE | Supprimer une alerte | Non |
| `/api/alerts` | GET | Lister toutes les alertes | Non |
| `/api/statistics` | GET | Stats d'utilisation de l'API | Non |
| `/api/originStatistics` | GET | Stats par plateforme source | Non |

### 1.3 Sources agrégées

56+ plateformes actives dont LeBonCoin, SeLoger, PAP, Bien'ici, Orpi, Century21, Laforet, IAD, Safti, Capifrance, etc. Dédoublonnage automatique avec historique des fusions.

---

## 2. Définition d'une "bonne affaire" pour l'achat-revente

### 2.1 Critères exploitables via l'API

L'API MoteurImmo fournit des données riches qui permettent de construire un **score de "bonne affaire"**. Voici les signaux exploitables :

#### Signaux de prix (les plus importants)

| Signal API | Champ | Interprétation achat-revente |
|---|---|---|
| **Prix/m2 sous le marché** | `priceStats.priceGap` < 0 | Un `priceGap` de -0.20 = prix 20% sous la médiane. C'est LE signal le plus fort |
| **Baisse de prix** | `priceDrop` > 0 | Valeur entre 0 et 0.9. Ex: 0.15 = baisse de 15%. Vendeur qui lâche du lest |
| **Prix original vs actuel** | `originalPrice` vs `price` | Permet de calculer la marge de négo déjà consommée |
| **Prix/m2 absolu** | `pricePerSquareMeter` vs `priceStats.medianPrice` | Comparaison directe avec le marché local |
| **Prix/m2 bas du marché** | `priceStats.lowPrice` | Si le bien est proche du lowPrice, c'est déjà au plancher |

#### Signaux de motivation vendeur

| Signal API | Champ/option | Interprétation |
|---|---|---|
| **Republication** | `lastPublicationDate` non null | Bien retiré puis remis en vente = vendeur qui galère |
| **Ancienneté** | `creationDate` ancien (> 3-6 mois) | Plus c'est vieux, plus le vendeur est pressé |
| **Baisses multiples** | `history` avec `includeHistory: true` | Plusieurs baisses successives = forte pression |
| **Annonce particulier** | `publisher.type === "individual"` | Pas d'intermédiaire = négo directe, mais aussi agences pour nouer des relations |

#### Signaux de potentiel travaux (plus-value)

| Signal API | Champ/option | Interprétation |
|---|---|---|
| **Travaux à prévoir** | option `hasWorksRequired` | Décote à l'achat, plus-value après réno |
| **DPE mauvais** | `energyGrade` E, F, G | Potentiel de réno énergétique = forte plus-value |
| **Ancien** | `constructionYear` < 1970 | Potentiel de redistribution des espaces |
| **Mots-clés description** | `keywords: ["travaux", "rafraîchir", "rénover", "potentiel"]` | Signaux textuels dans la description |

### 2.2 Formule de scoring proposée

```
SCORE_AFFAIRE = (
    poids_prix      * score_prix_sous_marche(priceGap)      +  // 35%
    poids_drop       * score_baisse_prix(priceDrop)           +  // 20%
    poids_motivation * score_motivation_vendeur(ancienneté, republication, history) +  // 20%
    poids_travaux    * score_potentiel_travaux(DPE, hasWorks, constructionYear)      +  // 15%
    poids_localisation * score_quartier(commune, DVF_tendance)                        // 10%
)
```

**Seuils proposés :**
- Score > 80 : **Alerte immédiate** (appeler dans l'heure)
- Score 60-80 : **À étudier** (visite à programmer)
- Score 40-60 : **Surveiller** (attendre une baisse)
- Score < 40 : **Ignorer**

### 2.3 Filtres de recherche optimaux pour ton profil

```json
{
    "apiKey": "YOUR_API_KEY",
    "types": ["sale"],
    "categories": ["flat", "house"],
    "locations": [
        { "departmentCode": "94" },
        { "inseeCode": "75113" },
        { "inseeCode": "75118" },
        { "inseeCode": "75119" },
        { "inseeCode": "75120" },
        { "inseeCode": "92007" },
        { "inseeCode": "93055" },
        { "inseeCode": "93048" },
        { "inseeCode": "93059" },
        { "inseeCode": "93045" }
    ],
    "priceMax": 250000,
    "options": ["hasWorksRequired"],
    "sortBy": "creationDate-desc",
    "maxLength": 200,
    "includeHistory": true
}
```

> **Codes INSEE ajoutés :** 92007 = Bagneux, 93055 = Pantin, 93048 = Montreuil, 93059 = Le Pré-Saint-Gervais, 93045 = Les Lilas. Le département 94 couvre toutes les communes du Val-de-Marne (Vitry, Ivry, Champigny, Choisy, Cachan, Arcueil, Villejuif, Kremlin-Bicêtre, Joinville, Nogent, Fontenay, Maisons-Alfort).

**Variante sans filtre travaux** (pour ne rien rater) :
```json
{
    "apiKey": "YOUR_API_KEY",
    "types": ["sale"],
    "categories": ["flat", "house"],
    "locations": [
        { "departmentCode": "94" },
        { "inseeCode": "92007" },
        { "inseeCode": "93055" },
        { "inseeCode": "93048" },
        { "inseeCode": "93059" },
        { "inseeCode": "93045" },
        { "inseeCode": "75113" },
        { "inseeCode": "75118" },
        { "inseeCode": "75119" },
        { "inseeCode": "75120" }
    ],
    "priceMax": 250000,
    "sortBy": "lastEventDate-desc",
    "maxLength": 500,
    "includeHistory": true
}
```

**Variante baisses de prix récentes** :
```json
{
    "apiKey": "YOUR_API_KEY",
    "types": ["sale"],
    "categories": ["flat", "house"],
    "locations": [
        { "departmentCode": "94" },
        { "inseeCode": "92007" },
        { "inseeCode": "93055" },
        { "inseeCode": "93048" },
        { "inseeCode": "93059" },
        { "inseeCode": "93045" },
        { "inseeCode": "75113" },
        { "inseeCode": "75118" },
        { "inseeCode": "75119" },
        { "inseeCode": "75120" }
    ],
    "priceMax": 300000,
    "options": ["hasPriceChanged"],
    "lastPriceChangeDateAfter": "2026-03-01",
    "sortBy": "lastPriceChangeDate-desc",
    "maxLength": 200,
    "includeHistory": true
}
```

> Note : `priceMax` à 300k sur la variante baisses car un bien initialement à 280k qui baisse à 240k est intéressant.

---

## 3. Données de prix de marché : MeilleursAgents et alternatives

### 3.1 MeilleursAgents : pas d'API publique

**Constat :** MeilleursAgents ne propose **aucune API publique** pour les développeurs. Leur plateforme `data.meilleursagents.com` est cassée (erreur Docusaurus). L'accès aux données de prix par quartier est réservé à :
- L'interface web grand public (consultation manuelle)
- Le programme Pro partenaire pour les agences immobilières (environ 5 000 agences partenaires)
- Des widgets intégrables sur les sites d'agences partenaires (accès restreint)

**Verdict : inutilisable dans un pipeline automatisé.**

_Source : [MeilleursAgents Pro](https://pro.meilleursagents.com/), [data.meilleursagents.com](https://data.meilleursagents.com/home)_

### 3.2 Ce que MoteurImmo fournit déjà (bonne nouvelle)

L'API MoteurImmo inclut **nativement** des données de prix de marché dans chaque annonce via l'objet `priceStats` :

```json
"priceStats": {
    "rent": 1300,
    "profitability": 0.016,
    "lowPrice": 3793,
    "medianPrice": 4275,
    "highPrice": 5673,
    "priceGap": -0.182
}
```

| Champ | Description | Usage achat-revente |
|---|---|---|
| `lowPrice` | Prix/m2 bas de la commune pour ce type de bien | Plancher du marché = prix de revente minimum |
| `medianPrice` | Prix/m2 médian de la commune | Référence pour le prix de revente après réno |
| `highPrice` | Prix/m2 haut de la commune | Prix de revente optimiste (bien refait à neuf, premium) |
| `priceGap` | Ecart entre prix/m2 du bien et médiane | **Indicateur clé** : négatif = sous le marché |
| `rent` | Loyer mensuel estimé | Utile si plan B = mise en location |
| `profitability` | Rentabilité estimée | Indicateur investissement locatif |

**Limite :** les stats sont par **commune**, pas par quartier. Pour un quartier précis, il faut croiser avec d'autres sources.

### 3.3 DVF : données de transactions réelles (gratuit)

La base DVF (Demandes de Valeurs Foncières) fournit les **prix de vente réels** enregistrés par les notaires.

**API publique gratuite :** `https://api.cquest.org/dvf` ou via `data.gouv.fr`

| Avantage | Limite |
|---|---|
| Prix réels (pas des estimations) | Décalage de 3-6 mois (temps d'enregistrement) |
| Granularité par adresse exacte | Pas de description du bien (juste surface, nb pièces, prix) |
| Gratuit et illimité | Pas de photos ni d'état du bien |
| Historique depuis 2014 | Ile-de-France : base BIEN des notaires (plus complète) |

**Usage dans le pipeline :**
- Valider le prix de revente estimé sur un quartier précis
- Calculer le prix/m2 réel du quartier (plus fin que la commune MoteurImmo)
- Identifier les quartiers en hausse (tendance des transactions)

_Source : [DVF data.gouv.fr](https://www.data.gouv.fr/en/reuses/micro-api-dvf-demande-de-valeurs-foncieres/)_

### 3.4 Alternatives explorées

| Solution | API dispo | Prix marché | Pertinence |
|---|---|---|---|
| **MeilleursAgents** | Non (pas d'API publique) | Oui (web seulement) | Consultation manuelle uniquement |
| **MoteurImmo priceStats** | Oui (inclus) | Par commune | Suffisant pour un premier filtre |
| **DVF (data.gouv.fr)** | Oui (gratuit) | Par adresse exacte | Excellent pour valider le prix de revente |
| **Yanport** | Oui (payant) | Par commune | Redondant avec MoteurImmo |
| **Homadata/Wuest Partner** | Oui (payant) | Scoring quartier | Intéressant mais coût supplémentaire |

**Recommandation : MoteurImmo (priceStats) + DVF (gratuit) couvrent 90% du besoin. MeilleursAgents en consultation manuelle pour valider ponctuellement.**

---

## 4. Architecture technique : n8n + MoteurImmo

### 4.1 Stratégie recommandée : double approche

#### Approche 1 : Alertes webhook temps réel (nouvelles annonces)

```
MoteurImmo Alert API  →  Webhook n8n  →  Scoring  →  Notification
     (PUT /api/alert)      (POST)         (Code node)    (Telegram/Email)
```

**Avantages :** Réactivité maximale (10 min après publication)
**Attention :** Nécessite une **autorisation spéciale** à demander via le formulaire de contact MoteurImmo. Chaque annonce envoyée par webhook = 1 annonce facturée.

**Configuration alerte webhook :**
```json
PUT https://moteurimmo.fr/api/alert
{
    "apiKey": "YOUR_API_KEY",
    "name": "Bonnes affaires 94 - Apparts et maisons < 250k",
    "webhookUrl": "https://ton-n8n.com/webhook/moteurimmo-nouvelles-annonces",
    "watchedEvents": ["creation", "price change"],
    "query": {
        "types": ["sale"],
        "categories": ["flat", "house"],
        "locations": [
            { "departmentCode": "94" }
        ],
        "priceMax": 250000
    }
}
```

**Payload reçu par le webhook :**
```json
{
    "event": "creation",       // ou "price change", "republication", "update", "deletion"
    "alertId": "...",
    "name": "Bonnes affaires 94",
    "ads": [ /* liste d'annonces complètes */ ]
}
```

#### Approche 2 : Polling périodique (analyse de marché + baisses de prix)

```
Cron n8n (toutes les 2h)  →  POST /api/ads  →  Scoring  →  DB locale  →  Notification si score > seuil
```

**Avantages :** Plus de contrôle, détection des tendances, historique local
**Limites :** Légèrement moins réactif (délai du cron)

### 4.2 Pipeline n8n détaillé

```
┌─────────────────────────────────────────────────────────────────────┐
│                        PIPELINE N8N                                 │
│                                                                     │
│  ┌──────────┐    ┌──────────────┐    ┌──────────────┐              │
│  │ TRIGGER  │    │   FETCH      │    │   SCORING    │              │
│  │          │───▶│              │───▶│              │              │
│  │ Webhook  │    │ POST /ads    │    │ Code Node    │              │
│  │ ou Cron  │    │ GET /ad/{id} │    │ Calcul score │              │
│  └──────────┘    └──────────────┘    └──────┬───────┘              │
│                                             │                       │
│                                    ┌────────▼────────┐              │
│                                    │   ENRICHMENT    │              │
│                                    │                 │              │
│                                    │ DVF API (prix   │              │
│                                    │ réels quartier) │              │
│                                    └────────┬────────┘              │
│                                             │                       │
│                              ┌──────────────▼──────────────┐        │
│                              │        FILTER & ROUTE       │        │
│                              │                             │        │
│                              │  Score > 80 → URGENT        │        │
│                              │  Score 60-80 → A ETUDIER    │        │
│                              │  Score < 60 → LOG ONLY      │        │
│                              └──────┬──────────┬───────────┘        │
│                                     │          │                    │
│                          ┌──────────▼┐   ┌─────▼──────┐            │
│                          │ NOTIFY    │   │  STORE     │            │
│                          │           │   │            │            │
│                          │ Telegram  │   │ Notion DB  │            │
│                          │ + Fiche   │   │ ou Google  │            │
│                          │ résumée   │   │ Sheets     │            │
│                          └───────────┘   └────────────┘            │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 4.3 Node de scoring (Code Node n8n - JavaScript)

```javascript
// Scoring d'une annonce MoteurImmo pour achat-revente
function scoreAnnonce(ad) {
  let score = 0;

  // 1. Prix sous le marché (35% du score)
  if (ad.priceStats && ad.priceStats.priceGap !== null) {
    const gap = ad.priceStats.priceGap; // négatif = sous marché
    if (gap <= -0.30) score += 35;
    else if (gap <= -0.20) score += 30;
    else if (gap <= -0.10) score += 20;
    else if (gap <= -0.05) score += 10;
    else if (gap > 0.10) score -= 10; // au-dessus du marché = malus
  }

  // 2. Baisse de prix (20% du score)
  if (ad.priceDrop && ad.priceDrop > 0) {
    if (ad.priceDrop >= 0.20) score += 20;
    else if (ad.priceDrop >= 0.10) score += 15;
    else if (ad.priceDrop >= 0.05) score += 10;
    else score += 5;
  }

  // 3. Motivation vendeur (20% du score)
  const ageJours = (Date.now() - new Date(ad.creationDate)) / (1000*60*60*24);
  if (ageJours > 180) score += 10;       // > 6 mois
  else if (ageJours > 90) score += 5;    // > 3 mois

  if (ad.lastPublicationDate) score += 5; // republié = galère

  if (ad.history && ad.history.length > 2) score += 5; // multiples modifs

  // 4. Potentiel travaux / réno (15% du score)
  if (ad.options) {
    if (ad.options.includes('hasWorksRequired')) score += 10;
  }
  if (ad.energyGrade && ['E', 'F', 'G'].includes(ad.energyGrade)) score += 5;

  // 5. Localisation (10% du score)
  // Bonus pour les communes à forte demande
  const communesBonuses = {
    'Vitry-sur-Seine': 5, 'Ivry-sur-Seine': 7, 'Villejuif': 8,
    'Kremlin-Bicêtre': 8, 'Gentilly': 7, 'Arcueil': 7,
    'Cachan': 6, 'Alfortville': 5, 'Maisons-Alfort': 5,
    'Charenton-le-Pont': 4, 'Saint-Mandé': 3
  };
  if (ad.location && communesBonuses[ad.location.city]) {
    score += communesBonuses[ad.location.city];
  }

  return {
    score: Math.min(100, Math.max(0, score)),
    priorite: score >= 80 ? 'URGENT' : score >= 60 ? 'A_ETUDIER' : score >= 40 ? 'SURVEILLER' : 'IGNORER',
    details: {
      priceGap: ad.priceStats?.priceGap,
      priceDrop: ad.priceDrop,
      ageJours: Math.round(ageJours),
      commune: ad.location?.city,
      energyGrade: ad.energyGrade,
      prixM2: ad.pricePerSquareMeter,
      prixM2Median: ad.priceStats?.medianPrice
    }
  };
}
```

### 4.4 Message Telegram formaté

```javascript
function formatTelegram(ad, scoring) {
  const stars = scoring.priorite === 'URGENT' ? '***' :
                scoring.priorite === 'A_ETUDIER' ? '**' : '*';

  return `${stars} SCORE: ${scoring.score}/100 - ${scoring.priorite} ${stars}

${ad.title}
${ad.price.toLocaleString()} EUR | ${ad.surface} m2 | ${ad.pricePerSquareMeter} EUR/m2

Commune: ${ad.location?.city} (${ad.location?.postalCode})
DPE: ${ad.energyGrade || 'N/A'} | Pieces: ${ad.rooms || '?'}

Prix median commune: ${ad.priceStats?.medianPrice} EUR/m2
Ecart marche: ${((ad.priceStats?.priceGap || 0) * 100).toFixed(0)}%
${ad.priceDrop ? `Baisse: -${(ad.priceDrop * 100).toFixed(0)}%` : 'Pas de baisse'}
${ad.originalPrice ? `Prix initial: ${ad.originalPrice.toLocaleString()} EUR` : ''}

Annonceur: ${ad.publisher?.type === 'professional' ? ad.publisher.name : 'Particulier'}
${ad.publisher?.phone ? `Tel: ${ad.publisher.phone}` : ''}

${ad.url}`;
}
```

---

## 5. Stratégie relationnelle avec les agences

### 5.1 Identifier les agences actives via l'API

L'endpoint `POST /api/publishers` (gratuit, non facturé) permet de lister les agences actives sur ta zone :

```json
POST https://moteurimmo.fr/api/publishers
{
    "apiKey": "YOUR_API_KEY",
    "name": ".*"
}
```

Pour chaque agence, tu récupères :
- `name` : nom de l'agence
- `email` : email de contact
- `phone` : téléphone
- `sirenNumber` : SIREN (vérifiable sur societe.com)
- `address` : adresse postale
- `ads` : **liste des uniqueId de leurs annonces** (= leur stock actuel)

### 5.2 Pipeline "relation agences" dans n8n

```
POST /api/publishers (zone 94)
    → Filtrer agences avec > 5 annonces dans ta zone
    → Pour chaque agence : GET leurs annonces via includedIds
    → Scorer les annonces
    → Si bonnes affaires trouvées : ajouter l'agence dans ta liste de contacts
    → Tracker les agences qui ont régulièrement du stock intéressant
```

**Objectif :** identifier les 10-15 agences qui ont le plus de stock dans ta cible, puis les contacter en personne pour :
- Te positionner comme acheteur sérieux et réactif
- Être prévenu en avant-première des biens "off-market"
- Négocier des mandats de recherche informels

### 5.3 Détecter les opportunités "off-market" indirectes

Les annonces retirées rapidement (`POST /api/deletedAds`) dans ta zone peuvent indiquer :
- Un bien vendu très vite = quartier dynamique, bonne revente
- Une agence efficace = à contacter en priorité

---

## 6. Contraintes et points d'attention

### 6.1 Contraintes techniques

| Contrainte | Impact | Mitigation |
|---|---|---|
| **300 req/min** | Suffisant pour du polling toutes les 2h | Ne pas lancer plusieurs recherches en parallèle |
| **10 000 annonces max** | Utiliser les filtres de date (`creationDateAfter`, `lastChangeDateAfter`) | Requêter par tranches de dates |
| **Alertes webhook = autorisation spéciale** | Demander l'accès via formulaire de contact | Prévoir le polling comme fallback |
| **Webhook doit répondre en < 30s** | n8n peut timeout si le scoring est lourd | Répondre 200 immédiatement, traiter en async |
| **1 alerte envoyée = 1 annonce facturée** | Les alertes consomment le quota | Filtrer au maximum dans la query de l'alerte |

### 6.2 Coûts estimés (plan Agent 39 EUR/mois)

| Usage | Volume estimé | Impact |
|---|---|---|
| Polling toutes les 2h, 200 annonces | ~2 400 annonces/jour | Principal poste de consommation |
| Alertes webhook nouvelles annonces | ~50-100/jour (zone 94 < 250k) | Modéré |
| Détail annonce (enrichissement) | ~20-50/jour (score > 60 seulement) | Faible |
| Publishers (agences) | 1x/semaine | Gratuit (non facturé) |
| DeletedAds | 1x/jour | Gratuit (non facturé) |

### 6.3 Points d'attention juridiques

- Les données MoteurImmo sont destinées à un usage personnel/professionnel, pas à la republication
- Le contact direct des vendeurs/agences est légal tant qu'il respecte le RGPD
- Les données DVF sont publiques et librement utilisables

---

## 7. Plan d'implémentation recommandé

### Phase 1 : Setup de base (Semaine 1)

1. Souscrire plan Agent MoteurImmo (39 EUR/mois)
2. Récupérer la clé API
3. Tester les requêtes de base avec Postman/curl
4. Mettre en place n8n (self-hosted ou cloud)
5. Créer le workflow de polling basique (cron 2h + POST /api/ads)

### Phase 2 : Scoring et alertes (Semaine 2)

1. Implémenter le node de scoring dans n8n
2. Configurer les notifications Telegram
3. Mettre en place le stockage (Notion DB ou Google Sheets)
4. Demander l'autorisation webhook auprès de MoteurImmo
5. Créer les alertes webhook si autorisation obtenue

### Phase 3 : Enrichissement et intelligence (Semaine 3-4)

1. Intégrer l'API DVF pour validation des prix de revente
2. Lancer le pipeline "relation agences" (publishers)
3. Affiner les poids du scoring selon les premiers résultats
4. Ajouter les recherches MeilleursAgents manuelles pour les biens shortlistés
5. Créer un dashboard de suivi (Notion ou Google Sheets)

### Phase 4 : Optimisation continue (Mois 2-3)

1. Ajuster les filtres et le scoring en fonction des visites réelles
2. Construire la relation avec les agences identifiées
3. Tracker les annonces retirées pour mesurer la dynamique du marché
4. Préparer les dossiers de financement pour les biens ciblés

---

## 8. Sources

- [Documentation API MoteurImmo](https://moteurimmo.fr/documentation-api) (PDF local, 40 pages, mise à jour 20/03/2026)
- [Offre API MoteurImmo](https://moteurimmo.fr/offre-api)
- [MeilleursAgents Prix Immobilier](https://www.meilleursagents.com/prix-immobilier/)
- [MeilleursAgents Pro](https://pro.meilleursagents.com/)
- [DVF data.gouv.fr](https://www.data.gouv.fr/en/reuses/micro-api-dvf-demande-de-valeurs-foncieres/)
- [MoteurImmo MCP Server (GitHub)](https://github.com/MeilleursBiens/moteurimmo-mcp-server)
- [Comparatif API immobilières](https://www.api-immobilier.ovh/)
- [APIs immobilier France (GitHub Gist)](https://gist.github.com/alexauvray/098e615e6f01e402a9e222125ef87ae1)
- [Outils.immo - MoteurImmo](https://www.outils-immo.fr/outils/moteurimmo/)
- [Test et avis MoteurImmo 2026](https://estimationterrain.com/logiciels-immobilier/moteur-immo-avis-test)
