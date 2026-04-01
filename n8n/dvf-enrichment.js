// ============================================
// Node d'enrichissement DVF — n8n Code Node
// Input : annonces scorées (score >= 60, nouvelles uniquement)
// Output : annonces enrichies avec prix de revente DVF + marge nette recalculée
//
// API : https://api.cquest.org/dvf
// Params : code_commune, nature_mutation=Vente, type_local=Appartement
// Gratuit, pas de clé API, pas de rate limit documenté
// Attention : décalage 3-6 mois sur les transactions
// ============================================

// --- CONFIGURATION ---
var COUT_RENO_M2 = 1200;
var FRAIS_NOTAIRE_PCT = 0.08;
var FRAIS_AGENCE_REVENTE_PCT = 0.04;
var FISCALITE_NON_RP_PCT = 0.362;

// Mapping code postal -> code commune INSEE (les plus courants)
var CP_TO_INSEE = {
  '94400': '94028', // Vitry-sur-Seine
  '94200': '94041', // Ivry-sur-Seine
  '94500': '94017', // Champigny-sur-Marne
  '94600': '94022', // Choisy-le-Roi
  '94110': '94003', // Arcueil
  '94230': '94015', // Cachan
  '94240': '94043', // L'Hay-les-Roses
  '94250': '94034', // Gentilly
  '94270': '94044', // Le Kremlin-Bicêtre
  '94800': '94081', // Villejuif
  '94140': '94002', // Alfortville
  '94700': '94046', // Maisons-Alfort
  '94340': '94042', // Joinville-le-Pont
  '94130': '94058', // Nogent-sur-Marne
  '94120': '94033', // Fontenay-sous-Bois
  '92220': '92007', // Bagneux
  '75001': '75101', // Paris 1er
  '75002': '75102', // Paris 2e
  '75003': '75103', // Paris 3e
  '75004': '75104', // Paris 4e
  '75005': '75105', // Paris 5e
  '75006': '75106', // Paris 6e
  '75007': '75107', // Paris 7e
  '75008': '75108', // Paris 8e
  '75009': '75109', // Paris 9e
  '75010': '75110', // Paris 10e
  '75011': '75111', // Paris 11e
  '75012': '75112', // Paris 12e
  '75013': '75113', // Paris 13e
  '75014': '75114', // Paris 14e
  '75015': '75115', // Paris 15e
  '75016': '75116', // Paris 16e
  '75017': '75117', // Paris 17e
  '75018': '75118', // Paris 18e
  '75019': '75119', // Paris 19e
  '75020': '75120', // Paris 20e
};

var items = $input.all();
var results = [];

for (var i = 0; i < items.length; i++) {
  var annonce = items[i].json;
  var codeCommune = CP_TO_INSEE[annonce.code_postal] || null;

  if (!codeCommune || !annonce.surface) {
    // Pas de code commune connu ou pas de surface -> garder la marge existante
    annonce.dvf_source = false;
    results.push({ json: annonce });
    continue;
  }

  try {
    // Appel API DVF
    var url = 'https://api.cquest.org/dvf?code_commune=' + codeCommune +
              '&nature_mutation=Vente&type_local=Appartement';

    var response = await fetch(url);

    if (!response.ok) {
      // API down -> fallback sur la marge existante (médiane commune)
      annonce.dvf_source = false;
      annonce.dvf_error = 'HTTP ' + response.status;
      results.push({ json: annonce });
      continue;
    }

    var data = await response.json();
    var resultats = data.resultats || data.features || [];

    if (resultats.length === 0) {
      annonce.dvf_source = false;
      annonce.dvf_error = 'Aucune transaction trouvee';
      results.push({ json: annonce });
      continue;
    }

    // Filtrer les transactions récentes (< 2 ans) et de surface comparable (+/- 30%)
    var surfaceMin = annonce.surface * 0.7;
    var surfaceMax = annonce.surface * 1.3;
    var deuxAnsAgo = new Date();
    deuxAnsAgo.setFullYear(deuxAnsAgo.getFullYear() - 2);

    var txComparables = [];
    for (var j = 0; j < resultats.length; j++) {
      var tx = resultats[j];
      // Adapter selon la structure de réponse (peut être .properties ou directement)
      var props = tx.properties || tx;
      var surfTx = Number(props.surface_reelle_bati || props.surface) || 0;
      var prixTx = Number(props.valeur_fonciere) || 0;
      var dateTx = props.date_mutation ? new Date(props.date_mutation) : null;

      if (surfTx >= surfaceMin && surfTx <= surfaceMax && prixTx > 0) {
        if (!dateTx || dateTx >= deuxAnsAgo) {
          txComparables.push({
            prix: prixTx,
            surface: surfTx,
            prixM2: Math.round(prixTx / surfTx),
            date: props.date_mutation || 'inconnue'
          });
        }
      }
    }

    if (txComparables.length < 3) {
      // Pas assez de transactions comparables -> fallback
      annonce.dvf_source = false;
      annonce.dvf_comparables = txComparables.length;
      results.push({ json: annonce });
      continue;
    }

    // Calculer le prix/m2 médian des transactions comparables
    txComparables.sort(function(a, b) { return a.prixM2 - b.prixM2; });
    var medianIdx = Math.floor(txComparables.length / 2);
    var prixM2DVF = txComparables[medianIdx].prixM2;

    // Recalculer la marge avec le prix DVF
    var prix = Number(annonce.prix) || 0;
    var surface = Number(annonce.surface) || 0;
    var prixRevente = surface * prixM2DVF;
    var fraisNotaire = prix * FRAIS_NOTAIRE_PCT;
    var coutReno = surface * COUT_RENO_M2;
    var fraisAgence = prixRevente * FRAIS_AGENCE_REVENTE_PCT;
    var margeAvantImpot = prixRevente - fraisAgence - prix - fraisNotaire - coutReno;

    annonce.dvf_source = true;
    annonce.dvf_prix_m2 = prixM2DVF;
    annonce.dvf_comparables = txComparables.length;
    annonce.marge_detail = {
      prixRevente: Math.round(prixRevente),
      fraisNotaire: Math.round(fraisNotaire),
      coutReno: Math.round(coutReno),
      fraisAgence: Math.round(fraisAgence),
      margeAvantImpot: Math.round(margeAvantImpot),
      margeNetteRP: Math.round(margeAvantImpot),
      margeNetteNonRP: Math.round(margeAvantImpot * (1 - FISCALITE_NON_RP_PCT))
    };
    annonce.marge_nette_estimee = Math.round(margeAvantImpot);

  } catch (e) {
    // Erreur réseau ou parsing -> fallback
    annonce.dvf_source = false;
    annonce.dvf_error = String(e.message || e);
  }

  results.push({ json: annonce });
}

return results;
