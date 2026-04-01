// ============================================
// Node de scoring — n8n Code Node (Run Once for All Items)
// Input : annonces MoteurImmo (JSON)
// Output : annonces enrichies avec score + priorité
// ============================================

// --- CONFIGURATION (modifier ici pour calibrer) ---

const POIDS = {
  prixSousMarche: 0.35,
  baissePrix: 0.20,
  motivationVendeur: 0.20,
  potentielTravaux: 0.15,
  localisation: 0.10,
};

// Bonus localisation par commune (0-100, à calibrer après 2 semaines)
const BONUS_LOCALISATION = {
  // Priorité 1 — budget confortable
  'Vitry-sur-Seine': 90,
  'Champigny-sur-Marne': 75,
  'Choisy-le-Roi': 70,
  'Ivry-sur-Seine': 85,
  // Priorité 2 — budget serré
  'Bagneux': 65,
  'Cachan': 70,
  'Arcueil': 65,
  'Villejuif': 80,
  'Pantin': 60,
  'Montreuil': 55,
  'Le Kremlin-Bicêtre': 65,
  // Priorité 3 — opportuniste
  'Le Pré-Saint-Gervais': 50,
  'Les Lilas': 45,
  'Joinville-le-Pont': 50,
  'Nogent-sur-Marne': 45,
  'Fontenay-sous-Bois': 50,
  'Maisons-Alfort': 55,
  // Paris
  'Paris': 40,
};

// Coût réno par m² (pour estimation marge)
const COUT_RENO_M2 = 1200;
const FRAIS_NOTAIRE_PCT = 0.08;
const FRAIS_AGENCE_REVENTE_PCT = 0.04;
const FISCALITE_NON_RP_PCT = 0.362;

// --- FONCTIONS DE SCORING ---

function scorePrixSousMarche(priceGap) {
  // priceGap négatif = sous le marché. Ex: -0.20 = 20% sous la médiane
  if (priceGap === null || priceGap === undefined) return 30; // pas de données = neutre
  if (priceGap <= -0.30) return 100;
  if (priceGap <= -0.20) return 85;
  if (priceGap <= -0.15) return 70;
  if (priceGap <= -0.10) return 55;
  if (priceGap <= -0.05) return 40;
  if (priceGap <= 0) return 25;
  return 10; // au-dessus du marché
}

function scoreBaissePrix(priceDrop) {
  // priceDrop entre 0 et 0.9. Ex: 0.15 = baisse de 15%
  if (!priceDrop || priceDrop === 0) return 0;
  if (priceDrop >= 0.20) return 100;
  if (priceDrop >= 0.15) return 85;
  if (priceDrop >= 0.10) return 70;
  if (priceDrop >= 0.05) return 50;
  return 30;
}

function scoreMotivationVendeur(annonce) {
  let score = 0;

  // Ancienneté de l'annonce
  if (annonce.creationDate) {
    const joursEnLigne = Math.floor(
      (Date.now() - new Date(annonce.creationDate).getTime()) / (1000 * 60 * 60 * 24)
    );
    if (joursEnLigne > 180) score += 40;
    else if (joursEnLigne > 90) score += 30;
    else if (joursEnLigne > 60) score += 20;
    else if (joursEnLigne > 30) score += 10;
  }

  // Republication (retiré puis remis)
  if (annonce.lastPublicationDate && annonce.creationDate) {
    const creation = new Date(annonce.creationDate);
    const lastPub = new Date(annonce.lastPublicationDate);
    if (lastPub > creation) {
      score += 30; // signal fort de republication
    }
  }

  // Baisses multiples dans l'historique
  if (annonce.history && Array.isArray(annonce.history)) {
    const baisses = annonce.history.filter(h => h.type === 'price_drop' || (h.oldPrice && h.newPrice && h.newPrice < h.oldPrice));
    if (baisses.length >= 3) score += 30;
    else if (baisses.length >= 2) score += 20;
    else if (baisses.length >= 1) score += 10;
  }

  return Math.min(score, 100);
}

function scorePotentielTravaux(annonce) {
  let score = 0;

  // DPE
  const dpe = (annonce.energyGrade || '').toUpperCase();
  if (dpe === 'G') score += 40;
  else if (dpe === 'F') score += 30;
  else if (dpe === 'E') score += 15;

  // Travaux à prévoir
  if (annonce.hasWorksRequired) score += 30;

  // Année de construction
  if (annonce.constructionYear && annonce.constructionYear < 1970) score += 20;
  else if (annonce.constructionYear && annonce.constructionYear < 1990) score += 10;

  // Mots-clés dans le titre/description
  const texte = ((annonce.title || '') + ' ' + (annonce.description || '')).toLowerCase();
  const motsCles = ['travaux', 'rénover', 'rafraîchir', 'potentiel', 'à rénover', 'à rafraîchir'];
  if (motsCles.some(mot => texte.includes(mot))) score += 10;

  return Math.min(score, 100);
}

function scoreLocalisation(annonce) {
  const commune = annonce.city || annonce.commune || '';
  // Cherche dans la table de bonus
  for (const [nom, bonus] of Object.entries(BONUS_LOCALISATION)) {
    if (commune.toLowerCase().includes(nom.toLowerCase())) {
      return bonus;
    }
  }
  return 30; // commune non listée = bonus neutre
}

// --- CALCUL MARGE NETTE ESTIMÉE ---

function calculerMargeNette(annonce, prixReventeM2) {
  const prix = annonce.price || 0;
  const surface = annonce.surface || annonce.area || 0;
  if (!prix || !surface || !prixReventeM2) return null;

  const prixRevente = surface * prixReventeM2;
  const fraisNotaire = prix * FRAIS_NOTAIRE_PCT;
  const coutReno = surface * COUT_RENO_M2;
  const fraisAgence = prixRevente * FRAIS_AGENCE_REVENTE_PCT;
  const totalInvesti = prix + fraisNotaire + coutReno;
  const margeAvantImpot = prixRevente - fraisAgence - totalInvesti;

  return {
    prixRevente: Math.round(prixRevente),
    fraisNotaire: Math.round(fraisNotaire),
    coutReno: Math.round(coutReno),
    fraisAgence: Math.round(fraisAgence),
    margeAvantImpot: Math.round(margeAvantImpot),
    margeNetteRP: Math.round(margeAvantImpot), // exonéré
    margeNetteNonRP: Math.round(margeAvantImpot * (1 - FISCALITE_NON_RP_PCT)),
  };
}

// --- SCORING PRINCIPAL ---

function scorerAnnonce(annonce) {
  const s1 = scorePrixSousMarche(annonce.priceGap ?? annonce.priceStats?.priceGap);
  const s2 = scoreBaissePrix(annonce.priceDrop);
  const s3 = scoreMotivationVendeur(annonce);
  const s4 = scorePotentielTravaux(annonce);
  const s5 = scoreLocalisation(annonce);

  const scoreTotal = Math.round(
    s1 * POIDS.prixSousMarche +
    s2 * POIDS.baissePrix +
    s3 * POIDS.motivationVendeur +
    s4 * POIDS.potentielTravaux +
    s5 * POIDS.localisation
  );

  let priorite;
  if (scoreTotal > 80) priorite = 'URGENT';
  else if (scoreTotal > 60) priorite = 'A_ETUDIER';
  else if (scoreTotal > 40) priorite = 'SURVEILLER';
  else priorite = 'IGNORER';

  // Estimation marge avec médiane commune comme proxy prix revente
  const prixReventeM2 = annonce.priceStats?.medianPrice || null;
  const marge = calculerMargeNette(annonce, prixReventeM2);

  return {
    // Données de l'annonce
    moteurimmo_id: String(annonce.id),
    titre: annonce.title || '',
    prix: annonce.price,
    surface: annonce.surface || annonce.area,
    prix_m2: annonce.pricePerSquareMeter,
    commune: annonce.city || annonce.commune || '',
    code_postal: annonce.postalCode || '',
    adresse: annonce.address || '',
    nb_pieces: annonce.rooms,
    dpe: (annonce.energyGrade || '').toUpperCase() || null,
    etage: annonce.floor ?? null,
    price_gap: annonce.priceGap ?? annonce.priceStats?.priceGap ?? null,
    price_drop: annonce.priceDrop || 0,
    prix_median_commune: annonce.priceStats?.medianPrice || null,
    url: annonce.url || '',
    publisher_type: annonce.publisher?.type || '',
    publisher_name: annonce.publisher?.name || '',
    publisher_phone: annonce.publisher?.phone || '',

    // Scoring
    score: scoreTotal,
    priorite,
    score_detail: { s1, s2, s3, s4, s5 },

    // Marge estimée (sera affinée par DVF ensuite)
    marge_nette_estimee: marge?.margeNetteRP || null,
    marge_detail: marge,
  };
}

// --- EXECUTION ---

const annonces = $input.all().map(item => item.json);
const resultats = annonces.map(scorerAnnonce);

return resultats.map(r => ({ json: r }));
