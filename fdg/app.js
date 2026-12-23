'use strict';
/* Maquette 2 — feuille de garde en 3 étapes : présences, remplissage par glisser-déposer, impression + enregistrement.
   Données fictives, enregistrées dans le navigateur (localStorage). Aucun remplissage automatique.
   Chaque garde enregistrée alimente l'historique des piquets par agent (compteurs des listes, statistiques).
   La connexion est simulée dans le navigateur : elle montre le parcours, elle ne protège pas les données. */
(() => {
  const CLE = 'fdg-maquette2-v2', CLE_SESSION = 'fdg-maquette2-session', MDP_DEMO = 'garde';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = graine => { let t = hash(String(graine)); return () => { t = (t + 0x6D2B79F5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
  const pct = x => Math.round(x * 100) + ' %';

  /* ---------- référentiel ---------- */
  // Compétences des professionnels : colonnes de l'onglet SPÉCIALITÉ du classeur d'origine. Les volontaires ont leur propre liste, plus courte.
  const COMP_SPP = { ca_fpt: 'CA FPT', ca_epa: 'CA EPA', ca1: 'CA 1 équipe', cond_vsav: 'Cond. VSAV', eq_vsav: 'Équipier VSAV', ca_fptl: 'CA FPTL', cond_epa: 'Cond. EPA', cond_feu: 'Cond. feu', vlm: 'VLM', reserve: 'Réserve', chef_eq: 'Chef d’équipe', eq_feu: 'Équipier feu', chimie: 'Chimie', nautique: 'Nautique', gmp: 'GMP', sd: 'SD', gaff: 'GAFF', smur: 'SMUR', remise: 'Remise', magasin: 'Magasin', eap: 'EAP' };
  const COMP_SPV = { ca1: 'CA 1 équipe', cond_vsav: 'Cond. VSAV', eq_vsav: 'Équipier VSAV', cond_vlm: 'Cond. VLM', chef_eq: 'Chef d’équipe', eq_feu: 'Équipier feu' };
  const COMP = Object.assign({}, COMP_SPP, COMP_SPV);
  const compsDe = a => a.statut === 'SPP' ? COMP_SPP : COMP_SPV;
  const GRADES = ['SAP', 'CAP', 'CAC', 'SGT', 'SGC', 'ADJ', 'ADC', 'LT', 'CNE'];
  const RANG = { SAP: 0, CAP: 1, CAC: 2, SGT: 3, SGC: 3, ADJ: 4, ADC: 5, LT: 6, CNE: 7 };
  // Fonctions qui donnent un compte de connexion (identifiant = matricule).
  const FONCTIONS = ['Chef de garde', 'Chef de section', 'Adjoint chef de section'];
  const ANCIENNES = { vsav: ['ca1', 'cond_vsav', 'eq_vsav'], bat_ce: ['chef_eq'], bal_ce: ['chef_eq'], bat_bal: ['eq_feu'], cours: [] }; // compétences renommées ou supprimées
  const ST_GARDE = ['Garde 24 h', 'Garde jour', 'Garde nuit'], ST_ABS = ['Congé', 'Syndicat', 'Stage', 'Maladie / AT'];

  // Postes de la feuille qui reçoivent un agent : cellule de la feuille d'origine, compétences acceptées (SPP et/ou SPV), famille.
  const POSTES = {};
  const poste = (id, cell, comp, fam, nom) => { POSTES[id] = { id, cell, comp, fam, nom }; };
  ['B', 'C', 'D'].forEach((c, i) => { const v = 'VSAV ' + (i + 1); poste(`VSAV${i + 1}.ca`, c + 12, ['ca1'], 'san', v + ' · chef d’agrès'); poste(`VSAV${i + 1}.cond`, c + 13, ['cond_vsav'], 'san', v + ' · conducteur'); poste(`VSAV${i + 1}.eq`, c + 14, ['eq_vsav'], 'san', v + ' · équipier'); });
  poste('VLM.cond', 'E12', ['vlm', 'cond_vlm'], 'vlm', 'VLM');
  poste('FPT.ca', 'C16', ['ca_fpt'], 'inc', 'Chef d’agrès FPT'); poste('FPTL.ca', 'C17', ['ca_fptl'], 'inc', 'Chef d’agrès FPTL'); poste('FPT.cond', 'C18', ['cond_feu'], 'inc', 'Conducteur feu');
  poste('BAT.chef', 'C19', ['chef_eq'], 'inc', 'Chef BAT'); poste('BAT.eq', 'C20', ['eq_feu'], 'inc', 'Équipier BAT'); poste('BAL.chef', 'C21', ['chef_eq'], 'inc', 'Chef BAL'); poste('BAL.eq', 'C22', ['eq_feu'], 'inc', 'Équipier BAL');
  poste('EPA.ca', 'D17', ['ca_epa'], 'epc', 'Chef d’agrès EPC'); poste('EPA.cond', 'D18', ['cond_epa'], 'epc', 'Conducteur EPC');
  // La compétence « réserve » : un seul conducteur, inscrit à la fois en VSR et en DIVERS.
  poste('VSR.cond', 'E18', ['reserve'], 'res', 'Conducteur VSR et divers');
  const MIROIRS = { F18: 'VSR.cond' }; // la case DIVERS reprend le conducteur de réserve
  const peut = (a, comps) => comps.some(c => a.comp.includes(c));
  const nomComps = comps => comps.map(c => COMP[c]).join(' ou ');
  const posteParCell = Object.fromEntries(Object.values(POSTES).filter(p => p.cell).map(p => [p.cell, p]));
  // Listes de candidats affichées de part et d'autre de la feuille : [titre, compétences acceptées, famille]
  const LISTES_G = [['CA FPT', ['ca_fpt'], 'inc'], ['CA FPTL', ['ca_fptl'], 'inc'], ['CA EPA', ['ca_epa'], 'epc'], ['Cond. feu', ['cond_feu'], 'inc'], ['Cond. EPA', ['cond_epa'], 'epc'], ['Chef d’équipe BAT / BAL', ['chef_eq'], 'inc'], ['Équipier BAT / BAL', ['eq_feu'], 'inc'], ['Réserve', ['reserve'], 'res']];
  // Familles du classeur d'origine (onglets SANITAIRE, VLM, INCENDIE, EPC, RESERVE).
  const FAMS = { san: 'Sanitaire', vlm: 'VLM', inc: 'Incendie', epc: 'EPC', res: 'Réserve' };
  const slotsDe = comp => Object.values(POSTES).filter(p => p.comp.join() === comp.join()); // cases de la feuille alimentées par une liste
  const LISTES_D = [['VSAV · chef d’agrès', ['ca1'], 'san'], ['VSAV · conducteur', ['cond_vsav'], 'san'], ['VSAV · équipier', ['eq_vsav'], 'san'], ['Cond. VLM', ['vlm', 'cond_vlm'], 'vlm']];

  /* ---------- dates ---------- */
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const numJour = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const plus = (s, j) => new Date((numJour(s) + j) * 864e5).toISOString().slice(0, 10);
  const sectionDeGarde = s => numJour(s) % 4 + 1;
  const aujourdhui = () => iso(new Date());
  const prochaineGarde = section => { let d = plus(aujourdhui(), 1); while (sectionDeGarde(d) !== section) d = plus(d, 1); return d; };
  const dateLongue = s => new Date(numJour(s) * 864e5).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const dateCourte = s => s.split('-').reverse().join('/');

  /* ---------- base d'agents fictive ---------- */
  const NOMS = 'MARTIN BERNARD THOMAS PETIT ROBERT RICHARD DURAND DUBOIS MOREAU LAURENT SIMON MICHEL LEFEBVRE LEROY ROUX DAVID BERTRAND MOREL FOURNIER GIRARD BONNET DUPONT LAMBERT FONTAINE ROUSSEAU VINCENT MULLER LEFEVRE FAURE ANDRE MERCIER BLANC GUERIN BOYER GARNIER CHEVALIER FRANCOIS LEGRAND GAUTHIER GARCIA PERRIN ROBIN CLEMENT MORIN NICOLAS HENRY ROUSSEL MATHIEU GAUTIER MASSON MARCHAND DUVAL DENIS DUMONT MARIE LEMAIRE NOEL MEYER DUFOUR MEUNIER BRUN BLANCHARD GIRAUD JOLY RIVIERE LUCAS BRUNET GAILLARD BARBIER ARNAUD MARTINEZ GERARD ROCHE RENARD SCHMITT ROY LEROUX COLIN VIDAL CARON PICARD ROGER FABRE AUBERT LEMOINE RENAUD DUMAS LACROIX OLIVIER PHILIPPE BOURGEOIS PIERRE BENOIT REY LECLERC PAYET ROLLAND LECLERCQ GUILLAUME LECOMTE LOPEZ JEAN DUPUY GUILLOT HUBERT BERGER CARPENTIER SANCHEZ DUPUIS MOULIN LOUIS DESCHAMPS HUET VASSEUR PEREZ BOUCHER FLEURY ROYER KLEIN JACQUET ADAM PARIS POIRIER MARTY AUBRY GUYOT CARRE CHARLES RENAULT CHARPENTIER MENARD MAILLARD BARON BERTIN BAILLY HERVE'.split(' ');
  function competences(grade, statut, r) {
    const c = new Set(), p = x => r() < x, g = RANG[grade], si = (cond, k) => { if (cond) c.add(k); };
    if (statut === 'SPP') {
      if (grade !== 'LT' && p(.92)) { c.add('eq_vsav'); c.add('cond_vsav'); si(g >= 2, 'ca1'); } si(grade !== 'LT', 'eq_feu');
      si(g >= 5 || (g === 4 && p(.5)), 'ca_fpt'); si(g === 6 || (g === 5 && p(.8)) || (g === 4 && p(.4)), 'ca_epa'); si(g >= 4 || (grade === 'SGC' && p(.5)), 'ca_fptl');
      si(g >= 1 && g <= 5 && p(.55), 'cond_feu'); si(g >= 1 && g <= 5 && p(.35), 'cond_epa'); si(g >= 3 && g <= 5 && p(.7), 'vlm'); si(g >= 3 && p(.8), 'reserve');
      si(g >= 2 && g <= 5, 'chef_eq');
      si(p(.1), 'chimie'); si(p(.15), 'nautique'); si(p(.08), 'gmp'); si(p(.08), 'sd'); si(p(.15), 'gaff');
      si(p(.2), 'smur'); si(p(.25), 'remise'); si(p(.2), 'magasin'); si(p(.25), 'eap');
    } else {
      c.add('eq_vsav'); si(!(grade === 'SAP' && p(.34)), 'eq_feu');
      si(g >= 2, 'chef_eq'); si(g >= 3, 'ca1'); si(g >= 1 && p(.6), 'cond_vsav'); si(g >= 3 && p(.5), 'cond_vlm');
    }
    return Object.keys(compsDe({ statut })).filter(k => c.has(k));
  }
  const NB_CHEFS = 4; // comptes par section : chef de section, adjoint, deux chefs de garde
  function semer() {
    const out = [], mats = new Set(); let n = 0;
    const matricule = id => { const r = rng('m' + id); let m; do m = String(10000 + Math.floor(r() * 90000)); while (mats.has(m)); mats.add(m); return m; };
    const SPP = 'LT ADC ADC ADC ADC ADC ADJ ADJ ADJ ADJ SGC SGC SGC SGC SGT SGT SGT CAC CAC CAC CAP CAP'.split(' '), SPV = 'ADJ SGT SGT CAC CAC CAP CAP SAP SAP SAP'.split(' ');
    const creer = (id, grade, statut, section, regime, fonction = '') => { const r = rng('a' + id); out.push({ id, matricule: matricule(id), nom: NOMS[n++], grade, statut, section, regime, chef: !!fonction, fonction, comp: competences(grade, statut, r) }); };
    for (let s = 1; s <= 4; s++) SPP.forEach((g, i) => creer(`s${s}p${i + 1}`, g, 'SPP', s, i % 3 !== 2 ? '24H' : '12H', i === 0 ? FONCTIONS[1] : i === 1 ? FONCTIONS[2] : i < NB_CHEFS ? FONCTIONS[0] : '')); // les premiers de la liste ont un compte
    for (let k = 0; k < 3; k++) SPV.forEach((g, i) => creer(`v${k}${i}`, g, 'SPV', null, '12H'));
    return out;
  }
  // Historique fictif de départ : NB_HISTO gardes passées par section, piquets tirés au sort parmi les présents compétents.
  const NB_HISTO = 40;
  function semerJournal(agents) {
    const J = {}, spv = agents.filter(a => a.statut === 'SPV');
    for (let s = 1; s <= 4; s++) {
      let d = plus(aujourdhui(), -1); while (sectionDeGarde(d) !== s) d = plus(d, -1);
      for (let k = 0; k < NB_HISTO; k++, d = plus(d, -4)) {
        const r = rng('h' + s + d), pris = {};
        const pres = agents.filter(a => a.statut === 'SPP' && a.section === s && r() < .85).concat(spv.filter(() => r() < .2));
        Object.values(POSTES).map(p => [r(), p]).sort((x, y) => x[0] - y[0]).forEach(([, p]) => { const c = pres.filter(a => !pris[a.id] && peut(a, p.comp)); if (c.length) pris[c[Math.floor(r() * c.length)].id] = p.id; });
        pres.forEach(a => { const n = a.statut === 'SPP' && a.regime === '24H' ? 1 : 0; (J[a.id] = J[a.id] || []).push({ d, s, j: 1, n, J: pris[a.id] || '', N: n ? pris[a.id] || '' : '' }); });
      }
    }
    for (const id in J) J[id].sort((x, y) => x.d < y.d ? -1 : 1);
    return J;
  }

  /* ---------- état ---------- */
  let memoire = null;
  const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)); } catch (e) { return memoire; } };
  function initial() { const t = aujourdhui(), agents = semer(); return { agents, journal: semerJournal(agents), section: sectionDeGarde(t), date: plus(t, 4), gardes: {}, etape: 1, seq: 1 }; }
  let etat = lire(); if (!etat || !etat.agents) etat = initial();

  /* ---------- connexion (simulée) ---------- */
  let session = null, erreurLogin = '';
  try { session = sessionStorage.getItem(CLE_SESSION); } catch (e) { /* pas de stockage : connexion le temps de la page */ }
  const moi = () => { const a = etat.agents.find(x => x.id === session); return a && a.chef ? a : null; };
  function ouvrirSession(id) { session = id; try { id ? sessionStorage.setItem(CLE_SESSION, id) : sessionStorage.removeItem(CLE_SESSION); } catch (e) { /* idem */ } }
  // Un chef de garde gère les SPP de sa section (et ceux qui n'ont pas de section), ainsi que tous les SPV.
  const gerable = (a, u = moi()) => !!u && !!a && (a.statut === 'SPV' || a.section === u.section || a.section == null);
  function loginHTML() {
    const chefs = s => etat.agents.filter(a => a.chef && a.section === s);
    return `<div class="login"><form class="carte" id="f-login"><h2>Connexion</h2><p class="note">Accès réservé aux chefs de garde, chefs de section et adjoints.</p>
        <label>Matricule<input name="mat" id="l-mat" inputmode="numeric" autocomplete="username" required></label>
        <label>Mot de passe<input name="mdp" id="l-mdp" type="password" autocomplete="current-password" required></label>
        ${erreurLogin ? `<p class="erreur">${esc(erreurLogin)}</p>` : ''}<button class="pr">Se connecter</button></form>
      <section class="carte"><h2>Comptes de démonstration <small>données fictives — mot de passe : ${MDP_DEMO}</small></h2>
        <div class="demo">${[1, 2, 3, 4].map(s => `<div><h3>Section ${s}</h3>${chefs(s).map(a => `<button data-act="demo" data-mat="${esc(a.matricule)}">${esc(nomAff(a))}<small>${esc(a.fonction)} · ${esc(a.matricule)}</small></button>`).join('') || '<em>aucun compte</em>'}</div>`).join('')}</div>
        <p class="note">Cliquer sur un compte remplit le formulaire. <button class="lien" data-act="reinit">Remettre la maquette à zéro</button></p></section></div>`;
  }
  let per = 'J';
  function sauver(redessiner = true) { memoire = etat; try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) { /* reste en mémoire */ } if (redessiner) rendre(); }

  const agent = id => etat.agents.find(a => a.id === id);
  function nomAff(a) { return a ? (a.grade + ' ' + a.nom).trim() : ''; }
  const cle = () => etat.section + '|' + etat.date;
  const titulaire = (a, section = etat.section) => a.statut === 'SPP' && a.section === section;
  function garde() {
    const k = cle(); let g = etat.gardes[k];
    if (!g) g = etat.gardes[k] = { pres: {}, extras: [], aff: { J: {}, N: {} }, libre: { J: {}, N: {} }, enregistree: false };
    etat.agents.forEach(a => { if (titulaire(a) && !g.pres[a.id]) g.pres[a.id] = a.regime === '12H' ? 'Garde jour' : 'Garde 24 h'; });
    g.extras = g.extras.filter(id => { const a = agent(id); return a && !titulaire(a); });
    return g;
  }
  const presG = (g, a, p) => { const s = g.pres[a.id]; return s === 'Garde 24 h' || (p === 'J' && s === 'Garde jour') || (p === 'N' && s === 'Garde nuit'); };
  const present = (a, p) => presG(garde(), a, p);
  const titulaires = () => etat.agents.filter(a => titulaire(a));
  const extras = () => garde().extras.map(agent);
  const effectif = () => titulaires().concat(extras());
  // Une case de saisie libre peut aussi recevoir un agent : clé « @cellule », sans piquet ni famille.
  const estLibre = k => k[0] === '@';
  const posteDuSlot = k => POSTES[k] || (estLibre(k) ? { id: k, comp: null, fam: '', nom: 'case libre', libre: true } : null);
  const posteDe = (id, p) => { const aff = garde().aff[p]; const k = Object.keys(aff).find(x => aff[x] === id); return k ? posteDuSlot(k) : null; };
  const groupe = a => titulaire(a) ? 0 : a.statut === 'SPP' ? 1 : 2;

  /* ---------- historique : etat.journal[agent] = une ligne par garde où il était présent ----------
     { d: date, s: section de garde, j / n: présent le jour / la nuit, J / N: piquet tenu ('' = aucun) }
     Une garde = un jour : seuls la présence de jour et le piquet de jour entrent dans les compteurs et les ratios. */
  const slotDe = (g, p, id) => Object.keys(g.aff[p]).find(k => g.aff[p][k] === id && POSTES[k]) || '';
  function ecrireJournal(section, date, g) {
    const J = etat.journal;
    for (const id in J) J[id] = J[id].filter(e => !(e.d === date && e.s === section));
    etat.agents.filter(a => titulaire(a, section) || g.extras.includes(a.id)).forEach(a => {
      const j = presG(g, a, 'J') ? 1 : 0, n = presG(g, a, 'N') ? 1 : 0; if (!j && !n) return;
      (J[a.id] = J[a.id] || []).push({ d: date, s: section, j, n, J: j ? slotDe(g, 'J', a.id) : '', N: n ? slotDe(g, 'N', a.id) : '' });
      J[a.id].sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0);
    });
  }
  // États enregistrés avant l'historique : journal fictif de départ, puis les gardes déjà enregistrées par-dessus.
  function migrer() {
    if (etat.journal) return normaliser();
    etat.journal = semerJournal(etat.agents);
    for (const k in etat.gardes) { const g = etat.gardes[k], [sec, date] = k.split('|'); if (g.enregistree && g.aff && g.pres) ecrireJournal(+sec, date, g); }
    etat.agents.forEach(a => { delete a.h0; });
    normaliser();
  }
  // Ancien piquet « VTU / divers » : fusionné avec le conducteur VSR.
  function normaliser() {
    etat.agents.forEach(a => {
      if (a.chef && !FONCTIONS.includes(a.fonction)) a.fonction = FONCTIONS[0]; else if (!a.chef) a.fonction = '';
      if (a.grade === 'CCH') a.grade = 'CAC'; // ancien libellé du grade
      if (a.comp.some(c => c in ANCIENNES)) { const c = new Set(a.comp.flatMap(x => x in ANCIENNES ? ANCIENNES[x] : [x])); a.comp = Object.keys(compsDe(a)).filter(k => c.has(k)); }
    });
    for (const id in etat.journal) etat.journal[id].forEach(e => { for (const p of 'JN') if (e[p] === 'VTU.cond') e[p] = 'VSR.cond'; });
    for (const k in etat.gardes) { const g = etat.gardes[k]; if (g.aff) for (const p of 'JN') { const aff = g.aff[p] || {}; if (aff['VTU.cond']) { if (!aff['VSR.cond']) aff['VSR.cond'] = aff['VTU.cond']; delete aff['VTU.cond']; } } }
  }
  migrer();
  const famJour = e => e.j && POSTES[e.J] ? POSTES[e.J].fam : null;
  // Nombre de gardes par famille, comme l'onglet GENERAL du classeur.
  function comptes(lignes) { const c = { san: 0, vlm: 0, inc: 0, epc: 0, res: 0, tot: 0 }; lignes.forEach(e => { const f = famJour(e); if (f) { c[f]++; c.tot++; } }); return c; }
  // Lignes d'un agent hors garde affichée, plus celle-ci telle qu'elle est remplie si « avecCourante ».
  function histo(a, avecCourante = false) {
    const l = (etat.journal[a.id] || []).filter(e => !(e.d === etat.date && e.s === etat.section)), g = etat.gardes[cle()];
    if (avecCourante && g && presG(g, a, 'J')) l.push({ d: etat.date, s: etat.section, j: 1, J: slotDe(g, 'J', a.id) });
    return l;
  }
  // Ratio sanitaire = gardes au sanitaire / gardes avec un piquet (formule du classeur).
  function ratio(a, avecCourante = false) { const c = comptes(histo(a, avecCourante)); return c.tot ? c.san / c.tot : 0; }
  const moyenne = avec => { const t = titulaires(); return t.length ? t.reduce((s, a) => s + ratio(a, avec), 0) / t.length : 0; };
  // Compteur : nombre de gardes où l'agent était présent depuis son dernier passage sur un piquet qui vérifie « test ».
  // 1 = il le tenait à sa dernière garde ; null = jamais tenu. Les absences ne comptent pas.
  function compteur(a, test, avant = etat.date) {
    const l = (etat.journal[a.id] || []).filter(e => e.j && e.d < avant);
    for (let i = l.length - 1; i >= 0; i--) if (POSTES[l[i].J] && test(POSTES[l[i].J])) return l.length - i;
    return null;
  }

  // La nuit reprend le jour : agents encore présents la nuit (les 12 h jour sortent), dans les cases restées vides, et saisies libres.
  function recopierJour() { const g = garde(); for (const s in g.aff.J) { const a = agent(g.aff.J[s]); if (a && present(a, 'N') && !g.aff.N[s] && !posteDe(a.id, 'N')) g.aff.N[s] = a.id; } for (const c in g.libre.J) if (!g.libre.N[c] && !g.aff.N['@' + c]) g.libre.N[c] = g.libre.J[c]; }
  const preparerNuit = () => { if (!Object.keys(garde().aff.N).length) recopierJour(); }; // tant que la feuille de nuit est vide
  // Numéros des VSAV : propres à chaque garde ; une garde qui n'a pas les siens reprend les derniers saisis.
  const VSAV_DEFAUT = ['769', '678', '685']; // seul le numéro se modifie, le mot « VSAV » est fixe
  const nomsVsav = g => (g.vsav || etat.vsav || VSAV_DEFAUT).slice(0, 3).map(x => String(x).replace(/^\s*VSAV\s*/i, ''));
  function affecter(p, slot, id) { const aff = garde().aff[p]; for (const k in aff) if (aff[k] === id) delete aff[k]; aff[slot] = id; }
  function nettoyer() { const g = garde(), ids = new Set(effectif().map(a => a.id)); for (const p of 'JN') for (const k in g.aff[p]) { const a = agent(g.aff[p][k]); if (!posteDuSlot(k) || !a || !ids.has(a.id) || !present(a, p)) delete g.aff[p][k]; } }

  /* ---------- la feuille, au format du classeur d'origine (colonnes A à H, lignes 1 à 28) ---------- */
  const FUSIONS = { A1: [5, 1], F1: [2, 1], C3: [2, 1], E3: [2, 1], A16: [2, 1], A17: [2, 1], A18: [2, 1], A19: [1, 2], A21: [1, 2], A23: [1, 2], B25: [2, 1], E25: [2, 1], G17: [1, 2], G25: [2, 1], G26: [2, 1], G27: [2, 2] };
  const etaler = (noms, n) => { const out = noms.slice(0, n); if (noms.length > n) out[n - 1] = noms.slice(n - 1).join(' / '); while (out.length < n) out.push(''); return out; };
  function plan(p) {
    const g = garde(), P = {}, lib = g.libre[p];
    const E = (c, t, cl = '') => { P[c] = { t, cl: 'eti ' + cl }; };          // étiquette fixe
    const A = (c, t, cl = '') => { P[c] = { t, cl: 'auto ' + cl, auto: c }; }; // valeur calculée
    const X = (c, cl = '') => { P[c] = { libre: c, cl }; };                    // saisie libre
    const nomSlot = s => nomAff(agent(g.aff[p][s]));
    const pres = effectif().filter(a => present(a, p)), abs = m => titulaires().filter(a => g.pres[a.id] === m).map(nomAff);
    const spp = pres.filter(a => a.statut === 'SPP').length, spv = pres.filter(a => a.statut === 'SPV').length;
    E('A1', `FEUILLE DE GARDE SECTION ${etat.section}         du`, 'p t1'); A('F1', dateCourte(etat.date), 'p t1'); E('H1', p === 'J' ? 'JOUR' : 'NUIT', 'p t1');
    A('H2', spp + spv, 't2'); E('G3', 'SPP', 'p t3'); E('H3', 'SPV', 'p t3');
    E('A4', 'CHEF DE GROUPE', 'p'); X('B4', 'g t24'); E('C4', 'OFFICIER DE GARDE', 'p t3 pli'); X('D4', 'g t24'); E('E4', 'CHEF DE SECTION', 'p pli'); X('F4', 'g t24'); A('G4', spp, 'o t2'); A('H4', spv, 'o t2');
    E('A5', 'Conducteur VLO', 'p'); X('B5', 'g t2');
    E('C6', 'CONGES', 'p'); E('D6', 'SYNDICAT', 'p'); E('E6', 'STAGE', 'p'); E('F6', 'MALADES OU AT', 'p'); E('G6', 'SPV', 'p'); E('H6', 'SPP/ SPPV', 'p');
    [['C', 'Congé'], ['D', 'Syndicat'], ['E', 'Stage'], ['F', 'Maladie / AT']].forEach(([c, m]) => etaler(abs(m), 3).forEach((t, i) => A(c + (7 + i), t)));
    etaler(pres.filter(a => a.statut === 'SPV').map(nomAff), 6).forEach((t, i) => A('G' + (7 + i), t));
    etaler(pres.filter(a => groupe(a) === 1).map(nomAff), 6).forEach((t, i) => A('H' + (7 + i), t));
    E('A8', 'Csat jour', 'n'); X('B8', 'g'); E('A9', 'Csat nuit', 'n'); X('B9', 'g');
    nomsVsav(g).forEach((t, i) => { P['BCD'[i] + 11] = { vsav: i, t, cl: 'eti p' }; }); E('E11', 'VLM', 'p'); // numéros de VSAV modifiables
    E('A12', 'Chef d’Agrès', 'n'); E('A13', 'Conducteur', 'n'); E('A14', 'Equipier', 'n');
    E('G13', 'HYDRANT', 'p'); E('H13', 'REMPLACEMENT', 'p'); X('G14'); X('H14'); X('G15'); X('H15');
    E('A16', 'Chef d’Agrès FPT', 'r'); E('D16', 'EPC BEAL', 'p'); E('E16', 'VSR', 'p'); E('F16', 'DIVERS', 'p'); X('H16');
    E('A17', 'Chef d’Agrès FPTL', 'r'); X('E17'); X('F17'); E('G17', 'CONTENAIR-COUR', 'r pli'); A('H17', nomSlot('BAL.chef'));
    E('A18', 'Conducteur FEU', 'r'); A('H18', nomSlot('BAL.eq'));
    E('A19', 'BAT', 'n'); E('B19', 'Chef', 'n'); A('E19', nomSlot('BAT.eq')); A('F19', nomSlot('BAL.eq'));
    E('B20', 'Equipier', 'n'); E('G20', 'OPS DE GARDE', 'r gauche'); X('H20');
    E('A21', 'BAL', 'n'); E('B21', 'Chef', 'n'); E('G21', 'MAGASIN', 'r gauche'); X('H21');
    E('B22', 'Equipier', 'n'); E('G22', 'SMUR', 'r gauche'); X('H22'); E('G23', 'REMISE', 'r gauche'); X('H23'); E('G24', 'CADRE SPV', 'r gauche'); X('H24');
    E('A25', 'CHIMIE', 'r'); E('B25', 'NAUTIQUE', 'r'); E('D25', 'GMP', 'r'); E('E25', 'DIS/H', 'r'); E('G25', 'OFFICIER DE GARDE', 'p');
    A('G26', nomSlot('@D4') || lib.D4 || '', 'gras'); P.G27 = { t: '', cl: '' };
    for (const r of [26, 27, 28]) for (const c of 'ABCDEF') X(c + r);
    Object.values(POSTES).forEach(s => { if (s.cell) P[s.cell] = { slot: s.id, cl: '' }; });
    for (const c in MIROIRS) P[c] = { slot: MIROIRS[c], cl: '' };
    return P;
  }
  function pion(a, p, slot) { return `<span class="pion" draggable="true" data-agent="${a.id}" data-de="${slot}" title="${esc(nomAff(a))} — glisser vers n’importe quelle case · clic droit : retirer">${esc(nomAff(a))}</span><button class="x" data-act="retirer" data-slot="${slot}" title="Retirer de la feuille">×</button>`; }
  function feuilleHTML(p, edition) {
    const g = garde(), P = plan(p), couvert = new Set(); let h = `<div class="cadre"><table class="fg ${edition ? 'edition' : ''}"><colgroup>${[19.3, 21.4, 21, 20.6, 20.3, 21.4, 19, 27.3].map(w => `<col style="width:${(w / 170.3 * 100).toFixed(2)}%">`).join('')}</colgroup>`;
    for (let r = 1; r <= 28; r++) {
      h += `<tr class="l${r}">`;
      for (let ci = 0; ci < 8; ci++) {
        const c = 'ABCDEFGH'[ci] + r; if (couvert.has(c)) continue;
        const f = FUSIONS[c] || [1, 1], s = P[c];
        for (let i = 0; i < f[0]; i++) for (let j = 0; j < f[1]; j++) if (i || j) couvert.add('ABCDEFGH'[ci + i] + (r + j));
        const att = (f[0] > 1 ? ` colspan="${f[0]}"` : '') + (f[1] > 1 ? ` rowspan="${f[1]}"` : '');
        if (!s) { h += `<td class="v"${att}></td>`; continue; }
        if (s.slot) { const a = agent(g.aff[p][s.slot]); h += `<td class="slot ${s.cl}"${att} data-slot="${s.slot}" title="${esc(POSTES[s.slot].nom)} — ${esc(nomComps(POSTES[s.slot].comp))}">${a ? (edition ? pion(a, p, s.slot) : esc(nomAff(a))) : ''}</td>`; }
        else if (s.vsav != null) h += `<td class="${s.cl} vsav"${att}>VSAV ${edition ? `<input data-chg="vsav" data-i="${s.vsav}" value="${esc(s.t)}" maxlength="6" title="Numéro du VSAV pour cette garde — modifiable">` : esc(s.t)}</td>`;
        else if (s.libre) { const k = '@' + s.libre, a = agent(g.aff[p][k]), txt = g.libre[p][s.libre] || ''; h += `<td class="libre ${s.cl}"${att} data-slot="${k}">${a ? (edition ? pion(a, p, k) : esc(nomAff(a))) : edition ? `<input data-chg="libre" data-cell="${s.libre}" value="${esc(txt)}">` : esc(txt)}</td>`; }
        else h += `<td class="${s.cl}"${att}${s.auto ? ` data-auto="${s.auto}"` : ''}>${esc(s.t)}</td>`;
      }
      h += '</tr>';
    }
    return h + '</table></div>';
  }

  /* ---------- étape 1 : présences ---------- */
  const optStatut = (liste, courant) => liste.map(s => `<option ${s === courant ? 'selected' : ''}>${s}</option>`).join('');
  function etape1() {
    const g = garde(), ligne = (a, liste, retirable) => {
      const s = g.pres[a.id], abs = !ST_GARDE.includes(s);
      return `<tr class="${abs ? 'abs' : ''}"><td class="nom">${esc(nomAff(a))}</td><td><span class="b b-${a.statut.toLowerCase()}">${a.statut}</span>${a.statut === 'SPP' ? `<span class="b">${a.section ? 'S' + a.section : 'sans section'}</span><span class="b">${a.regime}</span>` : ''}</td>
        <td><select class="st ${abs ? 'st-abs' : ''}" data-chg="pres" data-id="${a.id}">${optStatut(liste, s)}</select></td>
        <td class="comp">${a.comp.length ? a.comp.map(c => `<span>${COMP[c]}</span>`).join('') : `<em>⚠ aucune compétence — à renseigner dans ${a.statut === 'SPP' ? (gerable(a) ? '⚙ SPP de la section' : 'les paramètres de sa section') : '⚙ Volontaires'}</em>`}</td>
        <td>${retirable ? `<button class="lien" data-act="extra-suppr" data-id="${a.id}">retirer</button>` : ''}</td></tr>`;
    };
    const recherche = (type, lib) => `<div class="rech"><input type="search" id="rech-${type}" data-rech="${type}" placeholder="${lib} : taper les premières lettres du nom…" autocomplete="off"><div class="sugg" id="sugg-${type}"></div></div>`;
    const tit = titulaires(), ext = extras(), renf = ext.filter(a => a.statut === 'SPP'), spv = ext.filter(a => a.statut === 'SPV');
    const nb = p => effectif().filter(a => present(a, p)).length;
    const table = l => `<table class="pres"><tbody>${l}</tbody></table>`;
    return `<div class="resume"><div class="carte"><b>${nb('J')}</b>présents le jour</div><div class="carte"><b>${nb('N')}</b>présents la nuit</div><div class="carte"><b>${tit.filter(a => !ST_GARDE.includes(g.pres[a.id])).length}</b>absents de la section</div></div>
      <div class="deux" style="margin:0 0 12px">
        <section class="carte"><h2>Volontaires <small>${spv.length}</small></h2>${recherche('SPV', 'Ajouter un SPV')}${table(spv.map(a => ligne(a, ST_GARDE, true)).join(''))}</section>
        <section class="carte"><h2>SPP en renfort <small>${renf.length}</small></h2>${recherche('SPP', 'Ajouter un SPP')}${table(renf.map(a => ligne(a, ST_GARDE, true)).join(''))}</section>
      </div>
      <section class="carte"><h2>Professionnels de la section ${etat.section} <small>${tit.length} agents — liste fixe, modifiable dans ⚙ SPP de la section</small></h2>${table(tit.map(a => ligne(a, ST_GARDE.concat(ST_ABS), false)).join(''))}</section>`;
  }
  function suggestions(type, texte) {
    const q = norm(texte), g = garde(), box = $('sugg-' + type); if (!box) return;
    if (!q) { box.innerHTML = ''; return; }
    const cand = etat.agents.filter(a => a.statut === type && !titulaire(a) && !g.extras.includes(a.id) && (norm(a.nom).startsWith(q) || norm(nomAff(a)).startsWith(q))).slice(0, 8);
    const existe = etat.agents.some(a => norm(a.nom) === q && a.statut === type);
    box.innerHTML = cand.map(a => `<button data-act="extra-ajout" data-id="${a.id}">${esc(nomAff(a))}<small>${a.statut}${a.section ? ' · section ' + a.section : ''}</small></button>`).join('')
      + (q.length >= 2 && !existe ? `<button class="creer" data-act="extra-creer" data-type="${type}" data-nom="${esc(q)}">+ Créer « ${esc(q)} » comme ${type} (saisie à la main)</button>` : '');
  }

  /* ---------- étape 2 : remplissage par glisser-déposer ---------- */
  function listeHTML([titre, comp, fam]) {
    const aff = garde().aff[per], slots = slotsDe(comp), ids = new Set(slots.map(p => p.id));
    // Piquet pourvu : la liste se réduit à son titre grisé.
    if (slots.length && slots.every(p => aff[p.id])) return `<div class="liste pourvu" title="Piquet pourvu — retirer l’agent de la feuille pour rouvrir la liste"><h3><span>${titre}</span><small>✓ ${esc(slots.map(p => nomAff(agent(aff[p.id]))).join(', '))}</small></h3></div>`;
    const libres = effectif().filter(a => present(a, per) && peut(a, comp) && !posteDe(a.id, per));
    const cpt = new Map(libres.map(a => [a.id, compteur(a, p => ids.has(p.id))])), c = a => cpt.get(a.id) == null ? -1 : cpt.get(a.id);
    // SPP de la section, puis renforts, puis SPV ; dans chaque groupe le compteur le plus élevé en haut, « jamais » en bas.
    libres.sort((x, y) => groupe(x) - groupe(y) || c(y) - c(x) || x.nom.localeCompare(y.nom));
    const tete = libres.length ? groupe(libres[0]) : -1, max = Math.max(0, ...libres.filter(a => groupe(a) === tete).map(c));
    const NOMG = ['SPP', 'SPP renforts', 'SPV']; let courant = -1, h = '';
    libres.forEach(a => {
      const gr = groupe(a), n = cpt.get(a.id); if (gr !== courant) { courant = gr; h += `<div class="grp">${NOMG[gr]}</div>`; }
      const info = n == null ? 'jamais tenu ce piquet' : n === 1 ? 'tenait ce piquet à sa dernière garde' : n + ' gardes depuis son dernier passage sur ce piquet';
      h += `<div class="it g${gr} ${gr === tete && max > 0 && n === max ? 'top' : ''}" draggable="true" data-agent="${a.id}" data-comp="${comp.join()}" title="${esc(nomAff(a) + ' — ' + info + ' · double-clic : affecter')}"><span>${esc(nomAff(a))}</span><i>${n == null ? '<em>jamais</em>' : `<b>${n}</b>`}${fam === 'san' ? ` · ${pct(ratio(a))}` : ''}</i></div>`;
    });
    return `<div class="liste fam-${fam}"><h3><span>${titre}</span><small>${libres.length}</small></h3><div class="corps">${h || '<div class="vide">personne</div>'}</div></div>`;
  }
  function controles() {
    const g = garde(), out = [];
    const vac = Object.values(POSTES).filter(s => s.cell && !g.aff[per][s.id]);
    if (vac.length) out.push(`<li class="avert"><span>▲</span>${vac.length} poste(s) vacant(s) : ${vac.map(s => esc(s.nom)).join(', ')}</li>`);
    effectif().forEach(a => { const j = posteDe(a.id, 'J'), n = posteDe(a.id, 'N'); if (a.statut === 'SPP' && j && n && (j.fam === 'inc' || j.fam === 'epc') && n.fam === 'san') out.push(`<li class="avert"><span>▲</span>${esc(nomAff(a))} : incendie le jour puis sanitaire la nuit</li>`); });
    const libres = effectif().filter(a => present(a, per) && !posteDe(a.id, per));
    for (const k in g.aff[per]) { const s = POSTES[k], a = agent(g.aff[per][k]); if (s && a && !peut(a, s.comp)) out.push(`<li class="avert"><span>▲</span>${esc(nomAff(a))} placé en « ${esc(s.nom)} » sans la compétence ${esc(nomComps(s.comp))}</li>`); }
    if (libres.length) out.push(`<li class="info"><span>i</span>${libres.length} agent(s) présent(s) non placé(s)</li>`);
    return out.join('') || '<li class="ok"><span>✓</span>Tous les postes sont pourvus</li>';
  }
  function etape2() {
    const nbP = effectif().filter(a => present(a, per)).length;
    return `<div class="outils">
        <span class="bascule"><button data-act="per" data-per="J" class="${per === 'J' ? 'actif' : ''}">Feuille de jour</button><button data-act="per" data-per="N" class="${per === 'N' ? 'actif' : ''}">Feuille de nuit</button></span>
        <span class="aide">${nbP} présents · glissez un nom sur la feuille, ou double-cliquez dessus pour l’affecter à son piquet. Sur la feuille, un nom se déplace vers n’importe quelle case ; clic droit pour le retirer.${per === 'N' ? ' Feuille de jour reprise, sans les agents de 12 h jour.' : ''}</span>
        <span class="pousse"></span>
        ${per === 'N' ? '<button data-act="copier" title="Recopie dans les cases vides de la nuit les agents du jour encore présents la nuit, ainsi que les saisies libres">Recopier le jour sur la nuit</button>' : ''}
        <button data-act="vider">Vider la feuille</button></div>
      <div class="atelier" id="atelier">
        <aside class="listes" data-zone="listes"><h2 class="tl">Incendie et réserve <small>gardes depuis le dernier passage sur le piquet — le plus élevé en haut, sur fond jaune</small></h2><div class="cols">${LISTES_G.map(listeHTML).join('')}</div></aside>
        <div class="centre">${feuilleHTML(per, true)}
          <ul class="ctrl">${controles()}</ul></div>
        <aside class="listes" data-zone="listes"><h2 class="tl">Sanitaire <small>compteur · ratio sanitaire</small></h2><div class="cols une">${LISTES_D.slice(0, 3).map(listeHTML).join('')}</div>
          <h2 class="tl" style="margin-top:10px">VLM <small>compteur</small></h2><div class="cols une">${LISTES_D.slice(3).map(listeHTML).join('')}</div></aside>
      </div>`;
  }

  /* ---------- étape 3 : impression et enregistrement ---------- */
  function repartitionHTML() {
    const t = titulaires().sort((x, y) => ratio(y, true) - ratio(x, true)), m = moyenne(true);
    return `<p class="note">Part des gardes passées au sanitaire (piquet de jour), professionnels de la section ${etat.section}. Moyenne ${pct(m)} (trait noir). L'écart indiqué est l'effet de cette garde.</p>` + t.map(a => {
      const av = ratio(a), ap = ratio(a, true), d = ap - av;
      return `<div class="e-l"><span class="e-n">${esc(nomAff(a))}</span><span class="e-b"><i class="${ap > m + .05 ? 'haut' : ap < m - .05 ? 'bas' : ''}" style="width:${ap * 150}%"></i><em style="left:${m * 150}%"></em></span><span class="e-v">${pct(ap)}${Math.abs(d) > .0005 ? ` <small class="${d > 0 ? 'plus' : 'moins'}">${d > 0 ? '+' : '−'}${Math.abs(d * 100).toFixed(1)}</small>` : ''}</span></div>`;
    }).join('');
  }
  function etape3() {
    const g = garde(), vac = p => Object.values(POSTES).filter(s => s.cell && !g.aff[p][s.id]).length;
    return `<div class="outils"><span class="etat ${g.enregistree ? 'oui' : 'non'}">${g.enregistree ? '✓ Garde enregistrée dans la base — les répartitions en tiennent compte' : 'Garde non enregistrée'}</span>
        <span class="aide">Postes vacants : ${vac('J')} le jour, ${vac('N')} la nuit</span><span class="pousse"></span>
        <button data-act="imprimer">Imprimer les feuilles de jour et nuit</button><button data-act="imprimer" data-per="J">Imprimer la feuille de jour</button><button data-act="imprimer" data-per="N">Imprimer la feuille de nuit</button>
        <button class="pr" data-act="enregistrer">${g.enregistree ? 'Enregistrer à nouveau' : 'Enregistrer dans la base'}</button>
        ${g.enregistree ? '<button data-act="suivante">Préparer la garde suivante ▶</button>' : ''}</div>
      <div class="fin"><div><section class="carte apercu">${feuilleHTML('J', false)}</section><section class="carte apercu">${feuilleHTML('N', false)}</section></div>
      <section class="carte"><h2>Répartition du sanitaire ${g.enregistree ? '' : '<small>si cette garde est enregistrée</small>'}</h2>${repartitionHTML()}</section></div>`;
  }

  /* ---------- statistiques : tableau « Général » du classeur et historique par agent ---------- */
  let vue = null, statAn = null, statAgent = null, statTri = { col: null, sens: 1 };
  // Statistiques visibles : les professionnels de sa section et les volontaires, pas les professionnels des autres sections.
  const visibleStat = a => !!a && (titulaire(a) || a.statut === 'SPV');
  const ORDRE = ['san', 'vlm', 'inc', 'epc', 'res'];
  function ficheHTML(a, an) {
    const l = (etat.journal[a.id] || []).filter(e => e.d.startsWith(an)).reverse(), c = comptes(l);
    const piquet = (la, s) => !la ? '<span class="doux">—</span>' : POSTES[s] ? `<span class="pq fam-${POSTES[s].fam}">${esc(POSTES[s].nom)}</span>` : '<span class="doux">sans piquet</span>';
    return `<h2>${esc(nomAff(a))} <small>${a.statut}${a.section ? ' · section ' + a.section : ''}${a.matricule ? ' · matricule ' + esc(a.matricule) : ''}</small></h2>
      <p class="note">Compteurs : nombre de gardes où l’agent était présent depuis son dernier passage, avant la garde du ${dateCourte(etat.date)}. 1 = il y était à sa dernière garde.</p>
      <div class="tuiles">${['san', 'epc', 'vlm', 'res', 'inc'].map(f => { const n = compteur(a, p => p.fam === f); return `<div class="tuile fam-${f}"><b>${n == null ? '—' : n}</b>${FAMS[f]}${n == null ? '<small>jamais</small>' : ''}</div>`; }).join('')}</div>
      <p class="note">Année ${an} : ${l.length} garde(s), dont ${c.tot} avec un piquet de jour · ratio sanitaire <b>${c.tot ? pct(c.san / c.tot) : '—'}</b></p>
      <div class="defile"><table class="stat histo"><thead><tr><th>Date</th><th>Section</th><th>Piquet de jour</th><th>Piquet de nuit</th></tr></thead>
      <tbody>${l.map(e => `<tr><td>${dateCourte(e.d)}</td><td>S${e.s}</td><td>${piquet(e.j, e.J)}</td><td>${piquet(e.n, e.N)}</td></tr>`).join('') || '<tr><td colspan="4">Aucune garde enregistrée cette année.</td></tr>'}</tbody></table></div>`;
  }
  function statsHTML() {
    const an = statAn || aujourdhui().slice(0, 4), annees = new Set([an, etat.date.slice(0, 4)]);
    for (const id in etat.journal) etat.journal[id].forEach(e => annees.add(e.d.slice(0, 4)));
    const deLAn = a => (etat.journal[a.id] || []).filter(e => e.d.startsWith(an));
    const COLS = [['nom', 'Nom'], ...ORDRE.map(f => [f, FAMS[f]]), ['psan', '% sanitaire'], ['pinc', '% incendie'], ['tot', 'Nombre de gardes']];
    const calc = a => { const c = comptes(deLAn(a)); return Object.assign(c, { a, nom: a.nom, psan: c.tot ? c.san / c.tot : -1, pinc: c.tot ? (c.inc + c.epc) / c.tot : -1 }); };
    // Tri au clic sur un libellé de colonne ; sans tri, l'ordre de la liste des agents.
    const trier = l => { const k = statTri.col; if (!k) return l; return l.sort((x, y) => statTri.sens * (k === 'nom' ? x.nom.localeCompare(y.nom) : x[k] - y[k]) || x.nom.localeCompare(y.nom)); };
    const ligne = c => `<tr data-act="stat-agent" data-id="${c.a.id}" class="${c.a.id === statAgent ? 'sel' : ''}"><td class="nom">${esc(nomAff(c.a))}</td>${ORDRE.map(f => `<td>${c[f]}</td>`).join('')}<td>${c.tot ? pct(c.psan) : '—'}</td><td>${c.tot ? pct(c.pinc) : '—'}</td><td><b>${c.tot}</b></td></tr>`;
    const table = l => `<table class="stat"><thead><tr>${COLS.map(([k, t]) => `<th data-act="stat-tri" data-col="${k}" class="${statTri.col === k ? 'tri' : ''}" title="Trier par cette colonne">${t}${statTri.col === k ? (statTri.sens > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>${trier(l.map(calc)).map(ligne).join('') || '<tr><td colspan="9">Aucun agent.</td></tr>'}</tbody></table>`;
    const autres = etat.agents.filter(a => a.statut === 'SPV' && deLAn(a).length);
    const sel = visibleStat(agent(statAgent)) ? agent(statAgent) : null;
    return `<div class="outils"><h2 style="margin:0">Général année</h2><select data-chg="stat-an">${[...annees].sort().reverse().map(y => `<option ${y === an ? 'selected' : ''}>${y}</option>`).join('')}</select>
        <span class="aide">Une garde = un jour : seul le piquet de la feuille de jour est compté. % sanitaire = sanitaire / total ; % incendie = (incendie + EPC) / total. Cliquer sur un libellé de colonne pour trier, sur un agent pour voir son historique.</span></div>
      <div class="stats"><div>
        <section class="carte"><h2>Professionnels de la section ${etat.section}</h2>${table(titulaires())}</section>
        <section class="carte" style="margin-top:12px"><h2>Volontaires <small>venus en garde en ${an} — toutes leurs gardes sont comptées</small></h2>${table(autres)}</section></div>
        <section class="carte fiche">${sel ? ficheHTML(sel, an) : '<p class="note">Cliquer sur un agent du tableau pour afficher ses compteurs et son historique (dates de garde et piquets).</p>'}</section></div>`;
  }

  /* ---------- paramétrage : une fenêtre pour les SPP de la section, une autre pour les volontaires ---------- */
  let filtre = '', fenetre = 'SPP';
  const dlg = () => $('dlg-' + fenetre);
  const listeParam = () => etat.agents.filter(a => a.statut === fenetre && gerable(a));
  function agentsLignes() {
    const u = moi(), spp = fenetre === 'SPP', q = norm(filtre), sel = (l, v, att) => `<select ${att}>${l.map(x => `<option ${String(x) === String(v) ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
    const l = listeParam().filter(a => !q || norm(nomAff(a)).includes(q) || norm(a.matricule).includes(q));
    return l.map(a => `<tr><td><input class="nom" data-chg="ag" data-champ="nom" data-id="${a.id}" value="${esc(a.nom)}" placeholder="NOM"></td>
      <td><input class="nom mat" data-chg="ag" data-champ="matricule" data-id="${a.id}" value="${esc(a.matricule)}" placeholder="Matricule" inputmode="numeric"></td>
      <td>${sel(GRADES, a.grade, `data-chg="ag" data-champ="grade" data-id="${a.id}"`)}</td>
      ${spp ? `<td>${sel(a.chef ? [1, 2, 3, 4] : [u.section, '—'], a.section || '—', `data-chg="ag" data-champ="section" data-id="${a.id}" title="${a.chef ? 'Section de rattachement : en changer fait passer cet agent, et son compte, dans l’autre section' : 'Section de rattachement'}"`)}</td><td>${sel(a.id === u.id ? FONCTIONS : ['—'].concat(FONCTIONS), a.fonction || '—', `class="${a.chef ? 'fct' : ''}" data-chg="ag" data-champ="fonction" data-id="${a.id}" title="Une fonction donne un compte de connexion (identifiant : matricule)"`)}</td><td>${sel(['24H', '12H'], a.regime, `data-chg="ag" data-champ="regime" data-id="${a.id}"`)}</td>` : ''}
      <td class="cases">${Object.keys(compsDe(a)).map(c => `<label><input type="checkbox" data-chg="ag-comp" data-id="${a.id}" data-comp="${c}" ${a.comp.includes(c) ? 'checked' : ''}>${COMP[c]}</label>`).join('')}</td>
      <td>${a.chef ? '' : `<button class="lien" data-act="ag-suppr" data-id="${a.id}" title="Supprimer cet agent">supprimer</button>`}</td></tr>`).join('') || `<tr><td colspan="${spp ? 8 : 5}">Aucun agent ne correspond.</td></tr>`;
  }
  function rendreAgents() {
    const d = dlg(), c = d.querySelector('.defile'), y = c.scrollTop, u = moi(), n = listeParam().length;
    d.querySelector('tbody').innerHTML = agentsLignes(); c.scrollTop = y;
    d.querySelector('.ag-nb').textContent = fenetre === 'SPP' ? `${n} agents` : `${n} agents · toutes sections`;
    const titre = d.querySelector('.ag-sec'); if (titre) titre.textContent = u.section;
  }
  function ouvrirParam(type) { if (!moi()) return; fenetre = type; filtre = ''; dlg().querySelector('.ag-filtre').value = ''; rendreAgents(); dlg().showModal(); }

  /* ---------- rendu général ---------- */
  const ETAPES = ['Présences', 'Feuille de garde', 'Impression et enregistrement'];
  function rendre() {
    const u = moi();
    if (!u) {
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      $('tete').innerHTML = '<a class="logo">Feuille de garde <small>maquette 2</small></a>'; $('etapes').innerHTML = ''; $('pied').innerHTML = '';
      $('contenu').innerHTML = loginHTML(); document.body.className = 'connexion'; return;
    }
    if (etat.section !== u.section) { etat.section = u.section; etat.date = prochaineGarde(u.section); etat.etape = 1; } // la feuille est toujours celle de la section du chef de garde connecté
    const g = garde(), ecartJ = numJour(etat.date) - numJour(aujourdhui());
    $('tete').innerHTML = `<a class="logo">Feuille de garde <small>maquette 2</small></a>
      <span class="b sect">Section ${etat.section}</span>
      <span class="date"><button data-act="prec" title="Garde précédente">◀</button><strong>${esc(dateLongue(etat.date))}</strong><button data-act="suiv" title="Garde suivante">▶</button>
      <small>${ecartJ === 0 ? "aujourd'hui" : ecartJ > 0 ? 'dans ' + ecartJ + ' j' : 'il y a ' + (-ecartJ) + ' j'}${g.enregistree ? ' · enregistrée' : ''}</small></span>
      <span class="pousse"></span><button data-act="stats" class="${vue === 'stats' ? 'actif' : ''}" title="Tableau général de l’année, ratios et historique par agent">Statistiques</button><button data-act="param" data-type="SPP" title="Paramétrage : professionnels de la section ${etat.section}">⚙ SPP de la section</button><button data-act="param" data-type="SPV" title="Paramétrage : tous les volontaires">⚙ Volontaires</button>
      <span class="qui">${esc(nomAff(u))}<small>${esc(u.fonction.toLowerCase())} · section ${u.section}</small></span><button data-act="deconnexion">Déconnexion</button>`;
    $('etapes').innerHTML = ETAPES.map((t, i) => `<button data-act="etape" data-n="${i + 1}" class="${!vue && etat.etape === i + 1 ? 'actif' : ''}">${t}</button>`).join('');
    if (vue === 'stats') { $('contenu').innerHTML = statsHTML(); $('pied').innerHTML = ''; document.body.className = 'vue-stats'; return; }
    $('contenu').innerHTML = etat.etape === 1 ? etape1() : etat.etape === 2 ? etape2() : etape3();
    $('pied').innerHTML = (etat.etape > 1 ? `<button data-act="etape" data-n="${etat.etape - 1}">◀ ${ETAPES[etat.etape - 2]}</button>` : '<span></span>') + (etat.etape < 3 ? `<button class="pr" data-act="etape" data-n="${etat.etape + 1}">${ETAPES[etat.etape]} ▶</button>` : '<span></span>');
    document.body.className = 'etape' + etat.etape;
  }

  /* ---------- actions ---------- */
  const actions = {
    prec: () => { etat.date = plus(etat.date, -4); sauver(); },
    suiv: () => { etat.date = plus(etat.date, 4); sauver(); },
    suivante: () => { etat.date = plus(etat.date, 4); etat.etape = 1; sauver(); },
    etape: d => { vue = null; etat.etape = +d.n; if (etat.etape === 3) preparerNuit(); sauver(); window.scrollTo(0, 0); },
    stats: () => { vue = vue === 'stats' ? null : 'stats'; rendre(); window.scrollTo(0, 0); },
    'stat-agent': d => { if (visibleStat(agent(d.id))) { statAgent = d.id; rendre(); } },
    'stat-tri': d => { statTri = statTri.col === d.col ? { col: d.col, sens: -statTri.sens } : { col: d.col, sens: d.col === 'nom' ? 1 : -1 }; rendre(); },
    'stat-an': (d, el) => { statAn = el.value; rendre(); },
    per: d => { per = d.per; if (per === 'N') preparerNuit(); sauver(); },
    pres: (d, el) => { garde().pres[d.id] = el.value; nettoyer(); sauver(); },
    'extra-ajout': d => { const g = garde(), a = agent(d.id); g.extras.push(a.id); g.pres[a.id] = a.statut === 'SPP' && a.regime === '24H' ? 'Garde 24 h' : 'Garde jour'; sauver(); const i = $('rech-' + a.statut); if (i) i.focus(); },
    'extra-creer': d => { const id = 'n' + (etat.seq++); etat.agents.push({ id, matricule: '', nom: d.nom, grade: d.type === 'SPP' ? 'SGT' : 'SAP', statut: d.type, section: null, regime: d.type === 'SPP' ? '24H' : '12H', chef: false, comp: [] }); actions['extra-ajout']({ id }); },
    'extra-suppr': d => { const g = garde(); g.extras = g.extras.filter(x => x !== d.id); delete g.pres[d.id]; nettoyer(); sauver(); },
    'menu-fermer': () => {},
    vsav: (d, el) => { const g = garde(), v = nomsVsav(g); v[+d.i] = el.value.replace(/^\s*VSAV\s*/i, '').trim() || VSAV_DEFAUT[+d.i]; g.vsav = v; etat.vsav = v.slice(); sauver(); },
    retirer: d => { delete garde().aff[per][d.slot]; sauver(); },
    vider: () => { if (confirm('Retirer tous les agents de la feuille de ' + (per === 'J' ? 'jour' : 'nuit') + ' ?')) { garde().aff[per] = {}; sauver(); } },
    copier: () => { recopierJour(); sauver(); },
    libre: (d, el) => { const g = garde(); g.libre[per][d.cell] = el.value; sauver(false); if (d.cell === 'D4') { const x = document.querySelector('.centre [data-auto="G26"]'); if (x) x.textContent = el.value; } },
    imprimer: d => { $('impression').innerHTML = [...(d.per || 'JN')].map(p => `<div class="page">${feuilleHTML(p, false)}</div>`).join(''); window.print(); },
    enregistrer: () => { const g = garde(); nettoyer(); g.vsav = nomsVsav(g); ecrireJournal(etat.section, etat.date, g); g.enregistree = true; g.le = new Date().toISOString(); sauver(); },
    param: d => ouvrirParam(d.type),
    'ag-fermer': () => dlg().close(),
    'ag-ajout': () => {
      const u = moi(), spp = fenetre === 'SPP'; if (!u) return;
      etat.agents.unshift({ id: 'n' + (etat.seq++), matricule: '', nom: '', grade: 'SAP', statut: fenetre, section: spp ? u.section : null, regime: spp ? '24H' : '12H', chef: false, comp: [] });
      filtre = ''; dlg().querySelector('.ag-filtre').value = ''; sauver(false); rendreAgents(); dlg().querySelector('.defile').scrollTop = 0; dlg().querySelector('tbody input.nom').focus();
    },
    'ag-suppr': d => { const a = agent(d.id); if (!gerable(a) || a.chef) return; if (confirm('Supprimer ' + (nomAff(a) || 'cet agent') + ' de la base ?')) { etat.agents = etat.agents.filter(x => x.id !== d.id); delete etat.journal[d.id]; sauver(false); rendreAgents(); } },
    ag: (d, el) => {
      const a = agent(d.id), u = moi(), v = el.value; if (!gerable(a)) return;
      if (d.champ === 'nom') a.nom = v.toUpperCase().trim(); else if (d.champ === 'matricule') a.matricule = v.trim();
      else if (d.champ === 'section') {
        if (a.statut !== 'SPP') return;
        if (a.chef) { if ([1, 2, 3, 4].includes(+v)) a.section = +v; } else a.section = v === '—' ? null : u.section;
        sauver(false); if (a.id === u.id) dlg().close(); else rendreAgents(); return; // en changeant sa propre section, on change de feuille
      }
      else if (d.champ === 'fonction') {
        if (a.statut !== 'SPP') return;
        const f = FONCTIONS.includes(v) ? v : ''; if (f || a.id !== u.id) { a.fonction = f; a.chef = !!f; if (a.chef && a.section == null) a.section = u.section; } // on ne retire pas sa propre fonction
        sauver(false); rendreAgents(); return;
      }
      else if (d.champ === 'grade' && GRADES.includes(v)) a.grade = v; else if (d.champ === 'regime' && a.statut === 'SPP') a.regime = v === '12H' ? '12H' : '24H';
      sauver(false);
    },
    'ag-comp': (d, el) => { const a = agent(d.id), ref = a && compsDe(a); if (!gerable(a) || !ref[d.comp]) return; const s = new Set(a.comp); el.checked ? s.add(d.comp) : s.delete(d.comp); a.comp = Object.keys(ref).filter(k => s.has(k)); sauver(false); },
    demo: d => { $('l-mat').value = d.mat; $('l-mdp').value = MDP_DEMO; $('l-mdp').focus(); },
    deconnexion: () => { vue = null; ouvrirSession(null); erreurLogin = ''; rendre(); },
    reinit: () => { if (confirm('Effacer toutes les données de la maquette (agents, gardes, historique) ?')) { etat = initial(); ouvrirSession(null); erreurLogin = ''; sauver(); } },
  };
  // Clic droit sur un agent de la feuille : petite fenêtre « Retirer l'agent ».
  function fermerMenu() { const m = $('menu'); if (m) m.hidden = true; }
  function ouvrirMenu(x, y, slot) {
    const m = $('menu'), a = agent(garde().aff[per][slot]), s = posteDuSlot(slot); if (!m || !a) return;
    m.innerHTML = `<b>${esc(nomAff(a))}</b><small>${esc(s && !s.libre ? s.nom : 'case libre')} · feuille de ${per === 'J' ? 'jour' : 'nuit'}</small><button class="pr" data-act="retirer" data-slot="${slot}">Retirer l’agent</button><button data-act="menu-fermer">Annuler</button>`;
    m.hidden = false; m.style.left = Math.min(x, window.innerWidth - 230) + 'px'; m.style.top = Math.min(y, window.innerHeight - 130) + 'px';
  }
  document.addEventListener('contextmenu', e => { const td = e.target.closest && e.target.closest('#atelier td[data-slot]'); if (!td || !garde().aff[per][td.dataset.slot]) return; e.preventDefault(); ouvrirMenu(e.clientX, e.clientY, td.dataset.slot); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') fermerMenu(); });
  // Double-clic sur un agent d'une liste : première case vide du piquet de cette liste.
  document.addEventListener('dblclick', e => {
    const it = e.target.closest && e.target.closest('.it[data-agent]'); if (!it) return;
    const aff = garde().aff[per], s = slotsDe(it.dataset.comp.split(',')).find(x => !aff[x.id]); if (s) { affecter(per, s.id, it.dataset.agent); sauver(); }
  });
  document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!e.target.closest('#menu') || el) fermerMenu(); if (el && actions[el.dataset.act]) actions[el.dataset.act](el.dataset, el); });
  document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el && actions[el.dataset.chg]) actions[el.dataset.chg](el.dataset, el); });
  document.addEventListener('input', e => { const el = e.target; if (el.dataset.rech) suggestions(el.dataset.rech, el.value); else if (el.classList.contains('ag-filtre')) { filtre = el.value; rendreAgents(); } });
  document.addEventListener('submit', e => {
    if (e.target.id !== 'f-login') return; e.preventDefault();
    const mat = $('l-mat').value.trim(), a = etat.agents.find(x => x.chef && x.matricule && x.matricule === mat);
    if (a && $('l-mdp').value === MDP_DEMO) { erreurLogin = ''; ouvrirSession(a.id); } else erreurLogin = 'Matricule ou mot de passe incorrect.';
    rendre(); if (!moi()) { $('l-mat').value = mat; $('l-mat').focus(); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.rech) { const b = $('sugg-' + e.target.dataset.rech).querySelector('button'); if (b) b.click(); } });
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', () => { if (moi()) { nettoyer(); sauver(); } }));

  /* ---------- glisser-déposer ---------- */
  let traine = null; // { id, de } : agent déplacé et, s'il vient de la feuille, sa case d'origine
  const fin = () => { traine = null; document.body.classList.remove('glisse'); document.querySelectorAll('.oui,.non,.survol,.cible').forEach(x => x.classList.remove('oui', 'non', 'survol', 'cible')); };
  document.addEventListener('dragstart', e => {
    const el = e.target.closest && e.target.closest('[data-agent]'); if (!el) return;
    traine = { id: el.dataset.agent, de: el.dataset.de || null }; e.dataTransfer.setData('text/plain', traine.id); e.dataTransfer.effectAllowed = 'move';
    const a = agent(traine.id);
    document.querySelectorAll('#atelier [data-slot]').forEach(td => { const k = td.dataset.slot; td.classList.add(traine.de || estLibre(k) || peut(a, POSTES[k].comp) ? 'oui' : 'non'); });
    fermerMenu();
    document.body.classList.add('glisse');
  });
  document.addEventListener('dragend', fin);
  document.addEventListener('dragover', e => {
    if (!traine) return;
    const td = e.target.closest('td.oui'), zone = e.target.closest('[data-zone]');
    document.querySelectorAll('.survol').forEach(x => x.classList.remove('survol'));
    document.querySelectorAll('[data-zone]').forEach(z => z.classList.toggle('cible', !!traine.de && z === zone));
    if (td) { td.classList.add('survol'); e.preventDefault(); } else if (zone && traine.de) e.preventDefault();
  });
  document.addEventListener('drop', e => {
    if (!traine) return; e.preventDefault();
    const td = e.target.closest('td.oui'), t = traine, g = garde(); fin();
    if (td) {
      const slot = td.dataset.slot, occupant = g.aff[per][slot];
      affecter(per, slot, t.id);
      if (estLibre(slot)) delete g.libre[per][slot.slice(1)]; // l'agent remplace le texte saisi
      if (occupant && occupant !== t.id && t.de) g.aff[per][t.de] = occupant; // échange de deux cases
      sauver();
    } else if (e.target.closest('[data-zone]') && t.de) { delete g.aff[per][t.de]; sauver(); }
  });

  window.addEventListener('storage', e => { if (e.key === CLE) { etat = lire() || etat; migrer(); rendre(); } });
  rendre();
})();
