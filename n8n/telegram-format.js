// ============================================
// Node de formatage fiche Telegram — n8n Code Node
// Input : annonces scorées + enrichies (score > 60)
// Output : message Telegram formaté par annonce
// ============================================

const annonces = $input.all().map(item => item.json);

const resultats = annonces.map(annonce => {
  const score = annonce.score || 0;
  const priorite = annonce.priorite || 'IGNORER';

  // Icônes de priorité
  let header;
  if (priorite === 'URGENT') {
    header = '🔴🔴🔴 SCORE: ' + score + '/100 — URGENT 🔴🔴🔴';
  } else if (priorite === 'A_ETUDIER') {
    header = '🟡🟡🟡 SCORE: ' + score + '/100 — A ETUDIER 🟡🟡🟡';
  } else {
    header = '⚪ SCORE: ' + score + '/100 — ' + priorite;
  }

  // Infos bien
  const surface = annonce.surface ? annonce.surface + 'm²' : '?m²';
  const prixFmt = annonce.prix ? annonce.prix.toLocaleString('fr-FR') + ' EUR' : '? EUR';
  const prixM2 = annonce.prix_m2 ? Math.round(annonce.prix_m2).toLocaleString('fr-FR') + ' EUR/m²' : '';
  const dpe = annonce.dpe ? 'DPE ' + annonce.dpe : '';
  const etage = annonce.etage !== null && annonce.etage !== undefined ? 'Étage ' + annonce.etage : '';
  const pieces = annonce.nb_pieces ? annonce.nb_pieces + ' pièces' : '';

  const ligne1 = [pieces ? 'T' + annonce.nb_pieces : '', surface, '—', annonce.commune, annonce.code_postal ? '(' + annonce.code_postal + ')' : '']
    .filter(Boolean).join(' ');
  const ligne2 = [prixFmt, prixM2, dpe].filter(Boolean).join(' | ');
  const ligne3 = [etage, pieces].filter(Boolean).join(' | ');

  // Marché
  let marcheBlock = '';
  if (annonce.prix_median_commune || annonce.price_gap !== null) {
    const mediane = annonce.prix_median_commune ? Math.round(annonce.prix_median_commune).toLocaleString('fr-FR') + ' EUR/m²' : '?';
    const ecart = annonce.price_gap !== null && annonce.price_gap !== undefined ? (annonce.price_gap * 100).toFixed(0) + '%' : '?';
    const baisse = annonce.price_drop ? '-' + (annonce.price_drop * 100).toFixed(0) + '%' : '';

    marcheBlock = '\n📊 Marché commune :\n' +
      '  Médiane : ' + mediane + '\n' +
      '  Écart : ' + ecart + '\n' +
      (baisse ? '  Baisse récente : ' + baisse + '\n' : '');
  }

  // Marge nette
  let margeBlock = '';
  const marge = annonce.marge_detail;
  if (marge && marge.prixRevente) {
    const source = annonce.dvf_source ? '(DVF)' : '(médiane commune)';
    margeBlock = '\n💰 Estimation marge nette :\n' +
      '  Prix revente estimé ' + source + ' : ' + marge.prixRevente.toLocaleString('fr-FR') + ' EUR\n' +
      '  Frais notaire : -' + marge.fraisNotaire.toLocaleString('fr-FR') + ' EUR\n' +
      '  Réno estimée (' + surface + ' × 1200 EUR) : -' + marge.coutReno.toLocaleString('fr-FR') + ' EUR\n' +
      '  Frais agence revente : -' + marge.fraisAgence.toLocaleString('fr-FR') + ' EUR\n' +
      '  Marge nette avant impôt : ' + (marge.margeAvantImpot >= 0 ? '+' : '') + marge.margeAvantImpot.toLocaleString('fr-FR') + ' EUR\n' +
      '  (RP = exonéré | non-RP = ' + (marge.margeNetteNonRP >= 0 ? '+' : '') + marge.margeNetteNonRP.toLocaleString('fr-FR') + ' EUR)\n';
  }

  // Vendeur
  const vendeurType = annonce.publisher_type === 'individual' ? 'Particulier' : (annonce.publisher_name || 'Agence');
  const phone = annonce.publisher_phone || '';
  const vendeurBlock = '\n👤 ' + vendeurType + (phone ? ' | ' + phone : '');

  // Lien
  const lienBlock = annonce.url ? '\n\n🔗 Voir l\'annonce : ' + annonce.url : '';

  // Message complet
  const message = header + '\n\n' +
    ligne1 + '\n' +
    ligne2 + '\n' +
    (ligne3 ? ligne3 + '\n' : '') +
    marcheBlock +
    margeBlock +
    vendeurBlock +
    lienBlock;

  return {
    json: {
      chatId: '', // sera rempli par le node Telegram
      message: message,
      // Passer les données pour Supabase
      ...annonce,
    }
  };
});

return resultats;
