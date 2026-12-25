'use strict';
/* Maquette 2 — feuille de garde en 3 étapes : présences, remplissage par glisser-déposer, impression + enregistrement.
   Données fictives, enregistrées dans le navigateur (localStorage). Aucun remplissage automatique.
   Chaque garde enregistrée alimente l'historique des piquets par agent (compteurs des listes, statistiques).
   La connexion est simulée dans le navigateur : elle montre le parcours, elle ne protège pas les données. */
(() => {
  // Données réelles facultatives : fichier local donnees.js, absent de la version publiée (qui reste fictive). Stockage séparé.
  // Prototype : si la page est servie avec config.js (FDG_SERVEUR), les données vivent dans la base du serveur, avec de vrais comptes.
  const SRV = !!globalThis.FDG_SERVEUR;
  const REEL = !SRV && globalThis.FDG_DONNEES && Array.isArray(globalThis.FDG_DONNEES.agents) ? globalThis.FDG_DONNEES : null;
  const CLE = REEL ? 'fdg-reel-v2' : 'fdg-maquette2-v2', CLE_SESSION = 'fdg-maquette2-session', CLE_UI = 'fdg-proto-ui', MDP_DEMO = 'garde';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = graine => { let t = hash(String(graine)); return () => { t = (t + 0x6D2B79F5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
  const pct = x => Math.round(x * 100) + ' %';

  /* ---------- référentiel ---------- */
  // Compétences des professionnels : colonnes de l'onglet SPÉCIALITÉ du classeur d'origine. Les volontaires ont leur propre liste, plus courte.
  const COMP_SPP = { ca_fpt: 'CA FPT', ca_epa: 'CA EPA', ca1: 'CA 1 équipe', cond_vsav: 'Cond. VSAV', eq_vsav: 'Équipier VSAV', ca_fptl: 'CA FPTL', cond_epa: 'Cond. EPA', cond_feu: 'Cond. feu', vlm: 'VLM', chef_eq: 'Chef d’équipe', eq_feu: 'Équipier feu', chimie: 'NRBC', nautique: 'Nautique', gmp: 'SMPM', gaff: 'DIS-H', smur: 'SMUR', remise: 'Remise', magasin: 'Magasin', eap: 'EAP' };
  const COMP_SPV = { ca1: 'CA 1 équipe', cond_vsav: 'Cond. VSAV', eq_vsav: 'Équipier VSAV', cond_vlm: 'Cond. VLM', chef_eq: 'Chef d’équipe', eq_feu: 'Équipier feu', csat_j: 'CSAT Jour', csat_n: 'CSAT Nuit' };
  const COMP = Object.assign({}, COMP_SPP, COMP_SPV);
  const compsDe = a => a.statut === 'SPP' ? COMP_SPP : COMP_SPV;
  const GRADES = ['SAP', 'CAL', 'CAC', 'SGT', 'SGC', 'ADJ', 'ADC', 'LT'];
  const RANG = { SAP: 0, CAL: 1, CAC: 2, SGT: 3, SGC: 3, ADJ: 4, ADC: 5, LT: 6 };
  // Fonctions qui donnent un compte de connexion (identifiant = nom).
  const FONCTIONS = ['Officier de garde', 'Sous-officier de garde', 'Chef de section', 'Adjoint chef de section'];
  const GARDE_DE = a => RANG[a.grade] >= 6 ? FONCTIONS[0] : FONCTIONS[1]; // ancien « chef de garde » : officier ou sous-officier selon le grade
  // Chefs de groupe proposés à l'étape Présences (noms à fournir).
  const CHEFS_GROUPE = REEL && REEL.chefsGroupe && REEL.chefsGroupe.length ? REEL.chefsGroupe.map(String) : [1, 2, 3, 4, 5, 6].map(n => 'Chef de groupe ' + n);
  const ANCIENNES = { vsav: ['ca1', 'cond_vsav', 'eq_vsav'], bat_ce: ['chef_eq'], bal_ce: ['chef_eq'], bat_bal: ['eq_feu'], cours: [], reserve: [], sd: [] }; // compétences renommées ou supprimées
  const ST_GARDE = ['Garde 24 h', 'Garde jour', 'Garde nuit'], ST_ABS = ['Congés', 'Syndicat', 'Stage', 'Maladie / AT', 'SMPM'];

  // Postes de la feuille qui reçoivent un agent : cellule de la feuille d'origine, compétences acceptées (SPP et/ou SPV), famille.
  const POSTES = {};
  const poste = (id, cell, comp, fam, nom) => { POSTES[id] = { id, comp, fam, nom }; }; // la cellule dépend du format de feuille de la section
  ['B', 'C', 'D'].forEach((c, i) => { const v = 'VSAV ' + (i + 1); poste(`VSAV${i + 1}.ca`, c + 12, ['ca1'], 'san', v + ' · chef d’agrès'); poste(`VSAV${i + 1}.cond`, c + 13, ['cond_vsav'], 'san', v + ' · conducteur'); poste(`VSAV${i + 1}.eq`, c + 14, ['eq_vsav'], 'san', v + ' · équipier'); });
  poste('VLM.cond', 'E12', ['vlm', 'cond_vlm'], 'vlm', 'VLM');
  poste('FPT.ca', 'C16', ['ca_fpt'], 'inc', 'Chef d’agrès FPT'); poste('FPTL.ca', 'C17', ['ca_fptl'], 'inc', 'Chef d’agrès FPTL'); poste('FPT.cond', 'C18', ['cond_feu'], 'inc', 'Conducteur feu');
  poste('BAT.chef', 'C19', ['chef_eq'], 'inc', 'Chef BAT'); poste('BAT.eq', 'C20', ['eq_feu'], 'inc', 'Équipier BAT'); poste('BAL.chef', 'C21', ['chef_eq'], 'inc', 'Chef BAL'); poste('BAL.eq', 'C22', ['eq_feu'], 'inc', 'Équipier BAL');
  poste('EPA.ca', 'D17', ['ca_epa'], 'epc', 'Chef d’agrès EPC'); poste('EPA.cond', 'D18', ['cond_epa'], 'epc', 'Conducteur EPC');
  const peut = (a, comps) => comps.some(c => a.comp.includes(c));
  const nomComps = comps => comps.map(c => COMP[c]).join(' ou ');
  // Piquets de l'historique repris du classeur, moins détaillés que les cases de la feuille (rôle au VSAV ou dans le binôme inconnu).
  const HISTO = { VSAV: { id: 'VSAV', fam: 'san', nom: 'VSAV' }, BAT: { id: 'BAT', fam: 'inc', nom: 'BAT', pour: ['chef_eq', 'eq_feu'] }, BAL: { id: 'BAL', fam: 'inc', nom: 'BAL', pour: ['chef_eq', 'eq_feu'] } };
  const piquetDe = id => POSTES[id] || HISTO[id] || null;
  // Listes de candidats affichées de part et d'autre de la feuille : [titre, compétences acceptées, famille]
  const LISTES_G = [['CA FPT', ['ca_fpt'], 'inc'], ['CA FPTL', ['ca_fptl'], 'inc'], ['CA EPA', ['ca_epa'], 'epc'], ['Cond. feu', ['cond_feu'], 'inc'], ['Cond. EPA', ['cond_epa'], 'epc'], ['Chef d’équipe BAT / BAL', ['chef_eq'], 'inc'], ['Équipier BAT / BAL', ['eq_feu'], 'inc']];
  // Familles du classeur d'origine (onglets SANITAIRE, VLM, INCENDIE, EPC) ; la réserve n'est plus un piquet.
  const FAMS = { san: 'Sanitaire', vlm: 'VLM', inc: 'Incendie', epc: 'EPC' };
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
      si(g >= 1 && g <= 5 && p(.55), 'cond_feu'); si(g >= 1 && g <= 5 && p(.35), 'cond_epa'); si(g >= 3 && g <= 5 && p(.7), 'vlm');
      si(g >= 2 && g <= 5, 'chef_eq');
      si(p(.1), 'chimie'); si(p(.15), 'nautique'); si(p(.08), 'gmp'); si(p(.15), 'gaff');
      si(p(.2), 'smur'); si(p(.25), 'remise'); si(p(.2), 'magasin'); si(p(.25), 'eap');
    } else {
      c.add('eq_vsav'); si(!(grade === 'SAP' && p(.34)), 'eq_feu');
      si(g >= 2, 'chef_eq'); si(g >= 3, 'ca1'); si(g >= 1 && p(.6), 'cond_vsav'); si(g >= 3 && p(.5), 'cond_vlm'); si(g >= 3 && p(.6), 'csat_j'); si(g >= 3 && p(.6), 'csat_n');
    }
    return Object.keys(compsDe({ statut })).filter(k => c.has(k));
  }
  // Compte administrateur : hors effectif, il choisit la section sur laquelle il travaille et y a tous les droits.
  const ADMIN = () => ({ id: 'admin', login: 'admin', nom: 'ADMINISTRATEUR', grade: '', statut: 'ADM', section: 1, regime: '', chef: true, admin: true, fonction: 'Administrateur', comp: [] });
  const NB_CHEFS = 4; // comptes par section : chef de section, adjoint, deux sous-officiers de garde
  function semer() {
    const out = []; let n = 0;
    if (REEL) { // agents réels
      REEL.agents.forEach((x, i) => { const id = 'r' + i, statut = x.statut === 'SPV' ? 'SPV' : 'SPP', fonction = statut === 'SPP' && FONCTIONS.includes(x.fonction) ? x.fonction : '', c = new Set(x.comp || []);
        out.push({ id, nom: String(x.nom || '').toUpperCase(), prenom: x.prenom || '', grade: GRADES.includes(x.grade) ? x.grade : 'SAP', statut, section: statut === 'SPP' && [1, 2, 3, 4].includes(x.section) ? x.section : null, regime: statut === 'SPP' && x.regime !== '12H' ? '24H' : '12H', chef: !!fonction, fonction, comp: Object.keys(compsDe({ statut })).filter(k => c.has(k)) }); });
      out.push(ADMIN()); return out;
    }
    const SPP = 'LT ADC ADC ADC ADC ADC ADJ ADJ ADJ ADJ SGC SGC SGC SGC SGT SGT SGT CAC CAC CAC CAL CAL'.split(' '), SPV = 'ADJ SGT SGT CAC CAC CAL CAL SAP SAP SAP'.split(' ');
    const creer = (id, grade, statut, section, regime, fonction = '') => { const r = rng('a' + id); out.push({ id, nom: NOMS[n++], grade, statut, section, regime, chef: !!fonction, fonction, comp: competences(grade, statut, r) }); };
    for (let s = 1; s <= 4; s++) SPP.forEach((g, i) => creer(`s${s}p${i + 1}`, g, 'SPP', s, i % 3 !== 2 ? '24H' : '12H', i === 0 ? 'Chef de section' : i === 1 ? 'Adjoint chef de section' : i < NB_CHEFS ? 'Sous-officier de garde' : '')); // les premiers de la liste ont un compte
    for (let k = 0; k < 3; k++) SPV.forEach((g, i) => creer(`v${k}${i}`, g, 'SPV', null, '12H'));
    out.push(ADMIN());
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

  // Historique réel fourni avec les données : { indice de l'agent: [[date, section, piquet], …] }.
  function journalReel() {
    const J = {}, src = REEL.journal || {};
    for (const i in src) J['r' + i] = src[i].filter(e => /^\d{4}-\d\d-\d\d$/.test(e[0]) && (!e[2] || piquetDe(e[2]))).map(e => ({ d: e[0], s: +e[1], j: 1, n: 0, J: e[2] || '', N: '' })).sort((x, y) => x.d < y.d ? -1 : 1);
    return J;
  }

  /* ---------- état ---------- */
  let memoire = null;
  const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)); } catch (e) { return memoire; } };
  function initial() { const t = aujourdhui(), agents = semer(); return { agents, journal: REEL ? journalReel() : semerJournal(agents), // pas d'historique fictif sur des agents réels
      section: sectionDeGarde(t), date: plus(t, 4), gardes: {}, etape: 1, seq: 1 }; }
  const vide = () => { const t = aujourdhui(); let ui = {}; try { ui = JSON.parse(localStorage.getItem(CLE_UI)) || {}; } catch (e) { /* sans stockage */ }
    return { agents: [], journal: {}, gardes: {}, masques: {}, masquesArch: {}, section: 1, date: /^\d{4}-\d\d-\d\d$/.test(ui.date || '') ? ui.date : plus(t, 4), etape: [1, 2, 3].includes(ui.etape) ? ui.etape : 1, seq: 1 }; };
  let etat = SRV ? vide() : lire(); if (!etat || !etat.agents) etat = initial();
  const idNeuf = pre => SRV ? pre + Math.random().toString(36).slice(2, 10) : pre + (etat.seq++); // sur le serveur, pas de compteur partagé

  /* ---------- connexion (simulée) ---------- */
  let session = null, erreurLogin = '', chefsLogin = null; // chefsLogin : comptes proposés sur la page de connexion du prototype
  if (!SRV) try { session = sessionStorage.getItem(CLE_SESSION); } catch (e) { /* pas de stockage : connexion le temps de la page */ }
  const moi = () => { const a = etat.agents.find(x => x.id === session); return a && a.chef ? a : null; };
  function ouvrirSession(id) { session = id; try { id ? sessionStorage.setItem(CLE_SESSION, id) : sessionStorage.removeItem(CLE_SESSION); } catch (e) { /* idem */ } }
  // Un compte (officier ou sous-officier de garde, chef de section, adjoint) gère les SPP de sa section (et ceux qui n'ont pas de section), ainsi que tous les SPV.
  const gerable = (a, u = moi()) => !!u && !!a && (a.statut === 'SPV' || a.section === u.section || a.section == null);
  function loginHTML() {
    const chefs = s => etat.agents.filter(a => a.chef && a.statut === 'SPP' && a.section === s);
    if (SRV) { // prototype : la liste des comptes vient du serveur (elle n'est servie que derrière le verrou d'accès du site)
      const l = chefsLogin || [], de = n => l.filter(c => c.section === n);
      return `<div class="login${l.length ? '' : ' seul'}"><form class="carte" id="f-login"><h2>Connexion</h2><p class="note">Accès réservé aux officiers et sous-officiers de garde, chefs de section et adjoints.${l.length ? ' Cliquez sur votre nom, puis tapez votre mot de passe.' : ' L’identifiant est le nom de famille.'}</p>
        <label>Identifiant (nom)<input name="ident" id="l-id" autocomplete="username" autocapitalize="characters" required></label>
        <label>Mot de passe<input name="mdp" id="l-mdp" type="password" autocomplete="current-password" required></label>
        ${erreurLogin ? `<p class="erreur">${esc(erreurLogin)}</p>` : ''}<button class="pr">Se connecter</button></form>
        ${l.length ? `<section class="carte"><h2>Qui se connecte ?</h2><div class="demo">${[1, 2, 3, 4].map(n => `<div><h3>Section ${n}</h3>${de(n).map(c => `<button type="button" data-act="choisir" data-ident="${esc(c.ident)}">${esc(c.nom)}<small>${esc(c.fonction)}</small></button>`).join('') || '<em>aucun compte</em>'}</div>`).join('')}</div></section>` : ''}</div>`;
    }
    return `<div class="login"><form class="carte" id="f-login"><h2>Connexion</h2><p class="note">Accès réservé aux officiers et sous-officiers de garde, chefs de section et adjoints.</p>
        <label>Identifiant (nom)<input name="ident" id="l-id" autocomplete="username" autocapitalize="characters" required></label>
        <label>Mot de passe<input name="mdp" id="l-mdp" type="password" autocomplete="current-password" required></label>
        ${erreurLogin ? `<p class="erreur">${esc(erreurLogin)}</p>` : ''}<button class="pr">Se connecter</button></form>
      <section class="carte"><h2>Comptes de démonstration <small>${REEL ? 'données réelles, locales à ce poste' : 'données fictives'} — mot de passe : ${MDP_DEMO}</small></h2>
        <div class="demo">${[1, 2, 3, 4].map(s => `<div><h3>Section ${s}</h3>${chefs(s).map(a => `<button data-act="demo" data-ident="${esc(identDe(a))}">${esc(nomAff(a))}<small>${esc(a.fonction)}</small></button>`).join('') || '<em>aucun compte</em>'}</div>`).join('')}</div>
        <p class="note"><button class="lien" data-act="demo" data-ident="admin">Compte administrateur</button> (identifiant : admin) — toutes les sections. Cliquer sur un compte remplit le formulaire. <button class="lien" data-act="reinit">Remettre la maquette à zéro</button></p></section></div>`;
  }
  const identDe = a => a.login || a.nom; // identifiant de connexion
  let per = 'J';
  function sauver(redessiner = true) {
    memoire = etat;
    if (SRV) { try { localStorage.setItem(CLE_UI, JSON.stringify({ date: etat.date, etape: etat.etape })); } catch (e) { /* sans stockage */ } planifier(); }
    else try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) { /* reste en mémoire */ }
    if (redessiner) rendre();
  }

  /* ---------- prototype : synchronisation avec le serveur ----------
     L'état est découpé en documents (un agent, l'historique d'un agent, une garde, un masque…). Après chaque modification, seuls les
     documents changés sont envoyés, avec la version connue ; si quelqu'un d'autre a modifié le même document entre-temps, le serveur
     refuse et renvoie sa version, qui remplace la nôtre. Les modifications des autres postes sont relevées régulièrement. */
  let srv = {}, rev = 0, pret = !SRV, enVol = false, encore = false, minuterie = null, etatSync = 'ok', aRendre = false, comptesAvec = null;
  const api = (methode, chemin, corps) => fetch(chemin, { method: methode, credentials: 'same-origin', headers: Object.assign({ 'X-FDG': '1' }, corps ? { 'Content-Type': 'application/json' } : {}), body: corps ? JSON.stringify(corps) : undefined })
    .then(r => r.json().catch(() => ({})).then(j => { if (!r.ok) { const e = new Error(j.erreur || 'Le serveur ne répond pas.'); e.code = r.status; throw e; } return j; }));
  const ordre = (x, y) => (x.o || 0) - (y.o || 0) || (x.id < y.id ? -1 : 1);
  const TIROIRS = { journal: 'journal', garde: 'gardes', masque: 'masques', masqueArch: 'masquesArch' };
  function decouper(e) {
    const m = {}; e.agents.forEach(a => { m['agent\t' + a.id] = a; });
    for (const s in TIROIRS) for (const c in e[TIROIRS[s]] || {}) m[s + '\t' + c] = e[TIROIRS[s]][c];
    if (e.vsav) m['meta\tvsav'] = e.vsav;
    if (e.chefsGroupe) m['meta\tchefsGroupe'] = e.chefsGroupe;
    return m;
  }
  function poserDoc(s, c, j) {
    if (s === 'agent') { const i = etat.agents.findIndex(a => a.id === c); if (j === null) { if (i >= 0) etat.agents.splice(i, 1); } else if (i >= 0) etat.agents[i] = j; else { etat.agents.push(j); etat.agents.sort(ordre); } }
    else if (TIROIRS[s]) { const o = etat[TIROIRS[s]] = etat[TIROIRS[s]] || {}; if (j === null) delete o[c]; else o[c] = j; }
    else if (s === 'meta' && c === 'vsav' && j) etat.vsav = j;
    else if (s === 'meta' && c === 'chefsGroupe') { if (Array.isArray(j)) etat.chefsGroupe = j; else delete etat.chefsGroupe; }
  }
  const noter = d => { srv[d.s + '\t' + d.c] = { t: d.j == null ? null : JSON.stringify(d.j), v: d.v }; };
  function chargerChefs() { return api('GET', '/api/chefs').then(r => { chefsLogin = Array.isArray(r.chefs) ? r.chefs : null; }, () => { chefsLogin = null; }).then(() => { if (!session) rendre(); }); }
  function charger() {
    return api('GET', '/api/etat').then(r => {
      srv = {}; rev = r.rev; etat = vide(); r.docs.forEach(d => { noter(d); poserDoc(d.s, d.c, d.j); }); etat.agents.sort(ordre);
      normaliser(); pret = true; rendre();
    });
  }
  function marquer(x) { etatSync = x; const el = $('sync'); if (el) { el.className = 'sync ' + x; el.textContent = LIB_SYNC[x]; } }
  const LIB_SYNC = { ok: '✓ synchronisé', envoi: '⟳ envoi…', erreur: '⚠ hors ligne — nouvel essai en cours' };
  function horsSession(e) { if (e && e.code === 401) { session = null; erreurLogin = 'Session expirée : reconnectez-vous.'; mq = null; rendre(); chargerChefs(); return true; } return false; }
  function planifier() { if (!SRV || !session) return; marquer('envoi'); clearTimeout(minuterie); minuterie = setTimeout(pousser, 400); }
  function pousser() {
    minuterie = null; if (!SRV || !session || !pret) return; if (enVol) { encore = true; return; }
    const local = decouper(etat), envoi = [];
    for (const k in local) { const t = JSON.stringify(local[k]); if (!srv[k] || srv[k].t !== t) envoi.push([k, t]); }
    for (const k in srv) if (srv[k].t !== null && !(k in local)) envoi.push([k, null]);
    if (!envoi.length) return marquer('ok');
    enVol = true; marquer('envoi');
    const cles = Object.fromEntries(envoi);
    api('POST', '/api/synchro', { ecritures: envoi.map(([k, t]) => { const [s, c] = k.split('\t'); return { s, c, j: t === null ? null : JSON.parse(t), v: srv[k] ? srv[k].v : 0 }; }) }).then(r => {
      enVol = false;
      r.ok.forEach(o => { const k = o.s + '\t' + o.c; srv[k] = { t: cles[k], v: o.v }; });
      r.conflits.forEach(d => { noter(d); poserDoc(d.s, d.c, d.j); }); // modifié ailleurs entre-temps (ou écriture non permise) : la version du serveur fait foi
      if (r.conflits.length) { normaliser(); rendre(); avertir(r.conflits.some(d => !d.interdit) ? 'Un autre poste a modifié les mêmes données : elles ont été rechargées, vérifiez votre dernière saisie.' : 'Cette modification n’est pas permise à votre compte : elle a été annulée.'); }
      if (encore) { encore = false; pousser(); } else marquer('ok');
    }).catch(e => { enVol = false; if (horsSession(e)) return; marquer('erreur'); clearTimeout(minuterie); minuterie = setTimeout(pousser, 5000); });
  }
  const tranquille = () => !traine && !porte && !document.querySelector('dialog[open]') && !/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '');
  function relever() {
    if (!SRV || !session || !pret || enVol || minuterie || document.hidden) return;
    api('GET', '/api/etat?depuis=' + rev).then(r => {
      let n = 0; r.docs.forEach(d => { const k = d.s + '\t' + d.c; if (srv[k] && srv[k].v >= d.v) return; noter(d); poserDoc(d.s, d.c, d.j); n++; });
      rev = r.rev; if (n) { normaliser(); aRendre = true; }
      if (aRendre && tranquille()) { aRendre = false; rendre(); } // on ne redessine pas pendant une saisie
    }).catch(horsSession);
  }
  function avertir(texte) { const m = $('menu'); if (!m) return; m.innerHTML = `<b>Synchronisation</b><small style="margin:0">${esc(texte)}</small><button data-act="menu-fermer">Fermer</button>`; m.hidden = false; m.style.left = Math.max(10, window.innerWidth - 250) + 'px'; m.style.top = '60px'; }
  if (SRV) { setInterval(relever, 15000); window.addEventListener('beforeunload', e => { if (enVol || minuterie) { e.preventDefault(); e.returnValue = ''; } }); }

  const agent = id => etat.agents.find(a => a.id === id);
  function nomAff(a) { return a ? (a.grade + ' ' + a.nom).trim() : ''; }
  const cle = () => etat.section + '|' + etat.date;
  const titulaire = (a, section = etat.section) => a.statut === 'SPP' && a.section === section;
  function garde() {
    const k = cle(); let g = etat.gardes[k];
    if (!g) g = etat.gardes[k] = { pres: {}, extras: [], aff: { J: {}, N: {} }, libre: { J: {}, N: {} }, resp: {}, enregistree: false };
    if (!g.resp) g.resp = {};
    if (!g.rempl) g.rempl = {}; // remplacements : { titulaire remplacé: remplaçant }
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
  // Remplacement : un pompier d'une autre section tient la garde d'un professionnel de la section. La feuille porte le nom du remplaçant
  // et ses compétences s'appliquent, mais la place, le piquet et donc les statistiques restent au nom du remplacé.
  const tenant = a => (a && agent(garde().rempl[a.id])) || a;
  const nomTenu = a => nomAff(tenant(a));
  const aptitudes = tenant; // un remplaçant a ses propres compétences et son propre compteur ; seul le piquet enregistré est compté au remplacé
  const remplacants = () => new Set(Object.values(garde().rempl));

  /* ---------- historique : etat.journal[agent] = une ligne par garde où il était présent ----------
     { d: date, s: section de garde, j / n: présent le jour / la nuit, J / N: piquet tenu ('' = aucun) }
     Une garde = un jour : seuls la présence de jour et le piquet de jour entrent dans les compteurs et les ratios. */
  const slotDe = (g, p, id) => Object.keys(g.aff[p]).find(k => g.aff[p][k] === id && POSTES[k]) || '';
  function ecrireJournal(section, date, g) {
    const J = etat.journal;
    for (const id in J) J[id] = J[id].filter(e => !(e.d === date && e.s === section));
    etat.agents.filter(a => titulaire(a, section) || g.extras.includes(a.id)).forEach(a => {
      const j = presG(g, a, 'J') ? 1 : 0, n = presG(g, a, 'N') ? 1 : 0; if (!j && !n) return;
      const l = { d: date, s: section, j, n, J: j ? slotDe(g, 'J', a.id) : '', N: n ? slotDe(g, 'N', a.id) : '' }; if (g.rempl && agent(g.rempl[a.id])) l.r = nomAff(agent(g.rempl[a.id])); // garde tenue par un remplaçant, comptée au remplacé
      (J[a.id] = J[a.id] || []).push(l);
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
  // Anciens libellés et piquets supprimés (VTU / divers, puis réserve : la case VSR devient une case libre).
  function normaliser() {
    if (!etat.agents.some(a => a.id === 'admin')) etat.agents.push(ADMIN());
    for (const nom of ['masques', 'masquesArch']) { const o = etat[nom]; if (o) for (const k in o) if (!o[k] || typeof o[k].c !== 'object' || typeof o[k].f !== 'object') delete o[k]; }
    if (etat.masques) for (const k in etat.masques) { const d = etat.masques[k].c.B5; if (d && d.k === 'x' && d.id === 'B5') { delete d.id; d.k = 'a'; d.a = 'officier'; }
      if (!Object.values(etat.masques[k].c).some(x => x.k === 'a' && x.a === 'rempl')) for (const c of ['H14', 'H15', 'H16']) { const x = etat.masques[k].c[c]; if (x && x.k === 'x' && x.id === c) { delete x.id; x.k = 'a'; x.a = 'rempl'; } } } // conducteur VLO = officier de garde
    etat.agents.forEach(a => {
      delete a.matricule; // les matricules ne servent plus
      if (a.admin) { a.login = 'admin'; return; }
      if (a.grade === 'CCH') a.grade = 'CAC'; else if (a.grade === 'CAP') a.grade = 'CAL'; else if (a.grade === 'CNE') a.grade = 'LT'; // anciens libellés des grades
      if (a.chef && !FONCTIONS.includes(a.fonction)) a.fonction = GARDE_DE(a); else if (!a.chef) a.fonction = '';
      if (a.comp.some(c => c in ANCIENNES)) { const c = new Set(a.comp.flatMap(x => x in ANCIENNES ? ANCIENNES[x] : [x])); a.comp = Object.keys(compsDe(a)).filter(k => c.has(k)); }
    });
    for (const id in etat.journal) etat.journal[id].forEach(e => { for (const p of 'JN') if (e[p] === 'VTU.cond' || e[p] === 'VSR.cond') e[p] = ''; });
    for (const k in etat.gardes) {
      const g = etat.gardes[k];
      if (g.pres) for (const id in g.pres) if (g.pres[id] === 'Congé') g.pres[id] = 'Congés';
      if (g.aff) for (const p of 'JN') { const aff = g.aff[p] || {}; for (const v of ['VSR.cond', 'VTU.cond']) if (aff[v]) { if (!aff['@F18']) aff['@F18'] = aff[v]; delete aff[v]; } }
    }
  }
  migrer();
  const famJour = e => e.j && piquetDe(e.J) ? piquetDe(e.J).fam : null;
  // Nombre de gardes par famille, comme l'onglet GENERAL du classeur.
  function comptes(lignes) { const c = { san: 0, vlm: 0, inc: 0, epc: 0, tot: 0 }; lignes.forEach(e => { const f = famJour(e); if (f) { c[f]++; c.tot++; } }); return c; }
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
    for (let i = l.length - 1; i >= 0; i--) if (piquetDe(l[i].J) && test(piquetDe(l[i].J))) return l.length - i;
    return null;
  }

  // La nuit reprend le jour : agents encore présents la nuit (les 12 h jour sortent), dans les cases restées vides, et saisies libres.
  function recopierJour() { const g = garde(), deja = new Set(Object.values(g.aff.N)); for (const s in g.aff.J) { const a = agent(g.aff.J[s]); if (a && present(a, 'N') && !g.aff.N[s] && !deja.has(a.id)) g.aff.N[s] = a.id; } for (const c in g.libre.J) if (!g.libre.N[c] && !g.aff.N['@' + c]) g.libre.N[c] = g.libre.J[c]; }
  const preparerNuit = () => { if (!Object.keys(garde().aff.N).length) recopierJour(); }; // tant que la feuille de nuit est vide
  // Numéros des VSAV : propres à chaque garde ; une garde qui n'a pas les siens reprend les derniers saisis.
  const VSAV_DEFAUT = ['769', '678', '685']; // seul le numéro se modifie, le mot « VSAV » est fixe
  const nomsVsav = g => (g.vsav || etat.vsav || VSAV_DEFAUT).slice(0, 3).map(x => String(x).replace(/^\s*VSAV\s*/i, ''));
  function affecter(p, slot, id) { const aff = garde().aff[p]; for (const k in aff) if (aff[k] === id) delete aff[k]; aff[slot] = id; }
  function nettoyer() { const g = garde(), ids = new Set(effectif().map(a => a.id));
    for (const id in g.rempl) { const a = agent(id), r = agent(g.rempl[id]); if (!a || !titulaire(a) || !r || titulaire(r) || !ST_GARDE.includes(g.pres[id]) || g.extras.includes(r.id)) delete g.rempl[id]; }
    for (const p of 'JN') for (const k in g.aff[p]) { const a = agent(g.aff[p][k]); if (!posteDuSlot(k) || !a || !ids.has(a.id) || !present(a, p)) delete g.aff[p][k]; }
    purgerLibres(); }
  // Un agent posé dans une case libre qui n'existe plus dans le format de la feuille (ou devenue automatique) en est retiré.
  function purgerLibres() { const g = garde(); for (const p of 'JN') { const P = plan(p), L = new Set(Object.values(P).filter(x => x.libre).map(x => '@' + x.libre)); for (const k in g.aff[p]) if (estLibre(k) && !L.has(k)) delete g.aff[p][k]; } }

  /* ---------- la feuille : un masque par section (colonnes A à H, lignes 1 à 28) ----------
     Le masque est une donnée, modifiable par le chef de section : { id, f: fusions { case: [largeur, hauteur] }, c: { case: contenu + apparence } }.
     Contenu k : 'e' libellé (t) · 's' piquet (s) · 'm' reprise d'un piquet (s) · 'a' champ automatique (a) · 'v' numéro de VSAV (i) · 'x' saisie libre (id).
     Apparence : bg couleur de fond, b gras, z taille (1 = normale), al alignement ('g' ou 'd'), pli retour à la ligne.
     Le masque place les piquets, il n'en crée pas. Pour l'instant le modèle de la section 3 (classeur 2026) sert aux quatre sections. */
  const COLS = 'ABCDEFGH', NL = 28;
  const COLGROUP = `<colgroup>${[19.3, 21.4, 21, 20.6, 20.3, 21.4, 19, 27.3].map(w => `<col style="width:${(w / 170.3 * 100).toFixed(2)}%">`).join('')}</colgroup>`;
  const etaler = (noms, n) => { const out = noms.slice(0, n); if (noms.length > n) out[n - 1] = noms.slice(n - 1).join(' / '); while (out.length < n) out.push(''); return out; };
  // Champs automatiques. Une liste occupe autant de lignes qu'elle a de cases sur le masque (remplies colonne par colonne, de haut en bas).
  const CHAMPS_LISTE = { conges: 'Congés', stage: 'Stage', maladie: 'Malade / AT', smpm: 'SMPM (absents)', spvp: 'SPV présents', renf: 'SPP en renfort', rempl: 'Remplacé / remplaçant' };
  const CHAMPS = Object.assign({ date: 'Date', periode: 'Jour / nuit', total: 'Effectif total', spp: 'Nombre de SPP', spv: 'Nombre de SPV', cdg: 'Chef de groupe', odg: 'Officier de garde', chefSection: 'Chef de section', csatJ: 'CSAT jour', csatN: 'CSAT nuit', officier: 'Officier de garde (rappel, conducteur VLO)' }, CHAMPS_LISTE);
  const RESP_LIBRE = { cdg: 'B4', odg: 'D4', chefSection: 'F4', csatJ: 'B8', csatN: 'B9' }; // champs choisis aux Présences : à défaut, la case reste en saisie libre (sous cette clé)
  const FONDS = { p: '#ffcc99', g: '#c0c0c0', o: '#ffcc00', r: '#fac090' }, TAILLES = { t1: 2, t2: 1.455, t3: 1.09, t24: 2.18 };
  const MASQUE_DEFAUT = (() => {
    const c = {}, st = (cl, d) => { cl.split(' ').forEach(x => { if (FONDS[x]) d.bg = FONDS[x]; else if (TAILLES[x]) { d.z = TAILLES[x]; if (x !== 't3') d.b = 1; } else if (x === 'gauche') d.al = 'g'; else if (x === 'pli') d.pli = 1; else if (x === 'gras') d.b = 1; }); return d; };
    const E = (a, t, cl = '') => { c[a] = st(cl, { k: 'e', t, b: 1 }); }, A = (a, f, cl = '') => { c[a] = st(cl, { k: 'a', a: f }); }, X = (a, cl = '') => { c[a] = st(cl, { k: 'x', id: a }); };
    const S = (s, a) => { c[a] = { k: 's', s }; }, M = (a, s) => { c[a] = { k: 'm', s }; };
    E('A1', 'FEUILLE DE GARDE SECTION {section}         du', 'p t1'); A('F1', 'date', 'p t1'); A('H1', 'periode', 'p t1');
    A('H2', 'total', 't2'); E('G3', 'SPP', 'p t3'); E('H3', 'SPV', 'p t3');
    E('A4', 'CHEF DE GROUPE', 'p'); A('B4', 'cdg', 'g t24'); E('C4', 'OFFICIER DE GARDE', 'p t3 pli'); A('D4', 'odg', 'g t24'); E('E4', 'CHEF DE SECTION', 'p pli'); A('F4', 'chefSection', 'g t24'); A('G4', 'spp', 'o t2'); A('H4', 'spv', 'o t2');
    E('A5', 'Conducteur VLO', 'p'); A('B5', 'officier', 'g t2'); // le conducteur VLO est toujours l'officier de garde
    E('C6', 'CONGES', 'p'); E('D6', 'CONGES', 'p'); E('E6', 'STAGE', 'p'); E('F6', 'MALADE / AT', 'p'); E('G6', 'SPV', 'p'); E('H6', 'SPP/ SPPV', 'p');
    for (let i = 0; i < 6; i++) A('CD'[Math.floor(i / 3)] + (7 + i % 3), 'conges');   // congés sur deux colonnes
    for (let i = 0; i < 3; i++) A('E' + (7 + i), 'stage');
    A('F7', 'maladie'); E('F8', 'SMPM', 'p'); A('F9', 'smpm');
    for (let i = 0; i < 7; i++) A('G' + (7 + i), 'spvp');
    for (let i = 0; i < 6; i++) A('H' + (7 + i), 'renf');
    E('A8', 'Csat jour'); A('B8', 'csatJ', 'g'); E('A9', 'Csat nuit'); A('B9', 'csatN', 'g');
    [0, 1, 2].forEach(i => { c['BCD'[i] + 11] = { k: 'v', i, b: 1, bg: FONDS.p }; }); E('E11', 'VLM', 'p'); // numéros de VSAV modifiables
    E('A12', 'Chef d’Agrès'); E('A13', 'Conducteur'); E('A14', 'Equipier');
    ['B', 'C', 'D'].forEach((x, i) => { S(`VSAV${i + 1}.ca`, x + 12); S(`VSAV${i + 1}.cond`, x + 13); S(`VSAV${i + 1}.eq`, x + 14); }); S('VLM.cond', 'E12');
    E('H13', 'REMPLACEMENT', 'p'); X('G14'); A('H14', 'rempl'); X('G15'); A('H15', 'rempl'); // remplacé / remplaçant
    // Incendie (colonne C) ; VLTT, VSR, DIVERS, CCF, EPC BEAL et GCA reprennent les mêmes agents, comme dans le classeur.
    E('A16', 'Chef d’Agrès FPT', 'r'); S('FPT.ca', 'C16'); E('D16', 'VLTT', 'p'); E('E16', 'VSR', 'p'); E('F16', 'DIVERS', 'p'); A('H16', 'rempl');
    E('A17', 'Chef d’Agrès FPTL', 'r'); S('FPTL.ca', 'C17'); M('D17', 'FPT.ca'); M('E17', 'FPTL.ca'); X('F17'); E('G17', 'CONTENAIR-COUR', 'r pli'); M('H17', 'BAL.chef');
    E('A18', 'Conducteur FEU', 'r'); S('FPT.cond', 'C18'); M('D18', 'BAL.chef'); M('E18', 'BAT.chef'); X('F18'); M('H18', 'BAL.eq');
    E('A19', 'BAT'); E('B19', 'Chef'); S('BAT.chef', 'C19'); X('D19'); M('E19', 'BAT.eq'); M('F19', 'BAL.eq');
    E('B20', 'Equipier'); S('BAT.eq', 'C20'); E('D20', 'CCF', 'p'); E('G20', 'EAP', 'r gauche'); X('H20');
    E('A21', 'BAL'); E('B21', 'Chef'); S('BAL.chef', 'C21'); M('D21', 'FPTL.ca'); E('E21', 'EPC BEAL', 'p'); E('F21', 'GCA', 'p'); E('G21', 'MAGASIN', 'r gauche'); X('H21');
    E('B22', 'Equipier'); S('BAL.eq', 'C22'); M('D22', 'FPT.cond'); S('EPA.ca', 'E22'); M('F22', 'EPA.ca'); E('G22', 'SMUR', 'r gauche'); X('H22');
    M('D23', 'BAT.chef'); S('EPA.cond', 'E23'); M('F23', 'EPA.cond'); E('G23', 'REMISE', 'r gauche'); X('H23');
    M('D24', 'BAT.eq'); E('G24', '', 'r gauche'); X('H24');
    E('A25', 'NRBC', 'r'); E('B25', 'NAUTIQUE', 'r'); E('D25', 'SMPM', 'r'); E('E25', 'DIS-H', 'r'); E('G25', 'OFFICIER DE GARDE', 'p');
    A('G26', 'officier', 'gras'); c.G27 = { k: 'e', t: '' };
    for (const r of [26, 27, 28]) for (const x of 'ABCDEF') X(x + r);
    return { id: 'defaut', c, f: { A1: [5, 1], F1: [2, 1], C3: [2, 1], E3: [2, 1], A16: [2, 1], A17: [2, 1], A18: [2, 1], A19: [1, 2], A21: [1, 2], A23: [1, 2], B25: [2, 1], E25: [2, 1], G17: [1, 2], G25: [2, 1], G26: [2, 1], G27: [2, 2] } };
  })();
  const masqueSection = (s = etat.section) => (etat.masques && etat.masques[s]) || MASQUE_DEFAUT;
  // Une garde passée et enregistrée garde le masque qu'elle avait ; les autres suivent le masque courant de la section.
  function masque() {
    const g = etat.gardes[cle()];
    if (g && g.enregistree && g.mq && etat.date < aujourdhui()) { if (g.mq === 'defaut') return MASQUE_DEFAUT; const a = etat.masquesArch && etat.masquesArch[g.mq]; if (a) return a; }
    return masqueSection();
  }
  const piquetsPoses = (M = masque()) => new Set(Object.values(M.c).filter(d => d.k === 's').map(d => d.s));
  function plan(p, M = masque()) {
    const g = garde(), P = {}, lib = g.libre[p];
    const nomSlot = s => nomTenu(agent(g.aff[p][s]));
    const pres = effectif().filter(a => present(a, p)), abs = m => titulaires().filter(a => g.pres[a.id] === m).map(nomAff);
    const resp = k => k === 'cdg' ? g.resp.cdg || '' : k === 'chefSection' ? nomAff(etat.agents.find(a => a.statut === 'SPP' && a.section === etat.section && a.fonction === 'Chef de section')) : nomAff(agent(g.resp[k])); // choix faits à l'étape Présences
    const spp = pres.filter(a => a.statut === 'SPP').length, spv = pres.filter(a => a.statut === 'SPV').length;
    const listes = { conges: abs('Congés'), stage: abs('Stage'), maladie: abs('Maladie / AT'), smpm: abs('SMPM'), spvp: pres.filter(a => a.statut === 'SPV').map(nomAff), renf: pres.filter(a => groupe(a) === 1).map(nomAff),
      rempl: titulaires().filter(a => present(a, p) && agent(g.rempl[a.id])).map(a => nomAff(a) + ' / ' + nomTenu(a)) };
    const valeurs = { date: dateCourte(etat.date), periode: p === 'J' ? 'JOUR' : 'NUIT', total: spp + spv, spp, spv, officier: resp('odg') || nomSlot('@D4') || lib.D4 || '' };
    const cases = Object.keys(M.c).sort((x, y) => x.charCodeAt(0) - y.charCodeAt(0) || x.slice(1) - y.slice(1)), lignes = {}, etale = {};
    cases.forEach(c => { const d = M.c[c]; if (d.k === 'a' && listes[d.a]) (lignes[d.a] = lignes[d.a] || []).push(c); });
    for (const a in lignes) etaler(listes[a], lignes[a].length).forEach((t, i) => { etale[lignes[a][i]] = t; });
    cases.forEach(c => {
      const d = M.c[c]; let s = null;
      if (d.k === 'e') s = { t: String(d.t || '').replace('{section}', etat.section), cl: 'eti' };       // libellé
      else if (d.k === 's') { if (POSTES[d.s]) s = { slot: d.s, cl: '' }; }                                // case d'un piquet
      else if (d.k === 'm') s = { t: nomSlot(d.s), cl: 'auto', auto: 'm' };                                // reprise d'un piquet
      else if (d.k === 'v') s = { vsav: d.i, t: nomsVsav(g)[d.i], cl: 'eti' };
      else if (d.k === 'x') s = { libre: d.id, cl: '' };                                                   // saisie libre
      else if (d.k === 'a') {
        if (listes[d.a]) s = { t: etale[c], cl: 'auto', auto: d.a };
        else if (RESP_LIBRE[d.a]) { const v = resp(d.a); s = v ? { t: v, cl: 'auto', auto: d.a } : { libre: RESP_LIBRE[d.a], cl: '' }; }
        else s = { t: valeurs[d.a] == null ? '' : valeurs[d.a], cl: 'auto', auto: d.a };
      }
      if (s) { s.d = d; P[c] = s; }
    });
    return P;
  }
  const couvertes = M => { const s = new Set(); for (const k in M.f) { const [w, h] = M.f[k], x = COLS.indexOf(k[0]), y = +k.slice(1); for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (i || j) s.add(COLS[x + i] + (y + j)); } return s; };
  const attFusion = (M, c) => { const f = M.f[c] || [1, 1]; return (f[0] > 1 ? ` colspan="${f[0]}"` : '') + (f[1] > 1 ? ` rowspan="${f[1]}"` : ''); };
  // Apparence d'une case : style en ligne ; la taille est aussi dans data-z, base de l'ajustement automatique du texte.
  function styleCase(d) {
    const s = ['font-weight:' + (d.b ? 700 : 400)], z = +d.z > 0 && +d.z !== 1 ? +d.z : 0;
    if (/^#[0-9a-f]{6}$/i.test(d.bg || '')) s.push('background-color:' + d.bg);
    if (z) s.push('font-size:' + z + 'em'); if (d.al === 'g' || d.al === 'd') s.push('text-align:' + (d.al === 'g' ? 'left' : 'right'));
    return ` style="${s.join(';')}"${z ? ` data-z="${z}"` : ''}`;
  }
  function pion(a, p, slot) { return `<span class="pion" draggable="true" data-agent="${a.id}" data-de="${slot}" title="${esc(nomTenu(a))}${tenant(a) !== a ? ' (remplace ' + esc(nomAff(a)) + ')' : ''} — glisser vers n’importe quelle case · clic droit : retirer">${esc(nomTenu(a))}</span><button class="x" data-act="retirer" data-slot="${slot}" title="Retirer de la feuille">×</button>`; }
  function feuilleHTML(p, edition) {
    const g = garde(), M = masque(), P = plan(p, M), couvert = couvertes(M); let h = `<div class="cadre"><table class="fg ${edition ? 'edition' : ''}">${COLGROUP}`;
    for (let r = 1; r <= NL; r++) {
      h += `<tr class="l${r}">`;
      for (let ci = 0; ci < 8; ci++) {
        const c = COLS[ci] + r; if (couvert.has(c)) continue;
        const s = P[c]; let att = attFusion(M, c);
        if (!s) { h += `<td class="v"${att}></td>`; continue; }
        att += styleCase(s.d); if (s.d.pli) s.cl += ' pli';
        if (s.slot) { const a = agent(g.aff[p][s.slot]); h += `<td class="slot ${s.cl}"${att} data-slot="${s.slot}" title="${esc(POSTES[s.slot].nom)} — ${esc(nomComps(POSTES[s.slot].comp))}">${a ? (edition ? pion(a, p, s.slot) : esc(nomTenu(a))) : ''}</td>`; }
        else if (s.vsav != null) h += `<td class="${s.cl} vsav"${att}>VSAV ${edition ? `<input data-chg="vsav" data-i="${s.vsav}" value="${esc(s.t)}" maxlength="6" title="Numéro du VSAV pour cette garde — modifiable">` : esc(s.t)}</td>`;
        else if (s.libre) { const k = '@' + s.libre, a = agent(g.aff[p][k]), txt = g.libre[p][s.libre] || ''; h += `<td class="libre ${s.cl}"${att} data-slot="${k}">${a ? (edition ? pion(a, p, k) : esc(nomTenu(a))) : edition ? `<input data-chg="libre" data-cell="${s.libre}" value="${esc(txt)}">` : esc(txt)}</td>`; }
        else h += `<td class="${s.cl}"${att}${s.auto ? ` data-auto="${s.auto}"` : ''}>${esc(s.t)}</td>`;
      }
      h += '</tr>';
    }
    return h + '</table></div>';
  }

  /* ---------- éditeur du masque, façon tableur : réservé au chef de section et à l'administrateur ----------
     On travaille sur une copie ; rien ne change sur les feuilles tant que le masque n'est pas enregistré. */
  let mq = null; // { section, m: copie de travail, a / b: coins de la sélection (a = case active), hist: états précédents }
  // Liste des chefs de groupe : commune aux quatre sections, modifiable par le chef de section et l'admin.
  const chefsGroupe = () => Array.isArray(etat.chefsGroupe) ? etat.chefsGroupe : CHEFS_GROUPE;
  const peutMasque = (u = moi()) => !!u && (!!u.admin || u.fonction === 'Chef de section');
  const clone = x => JSON.parse(JSON.stringify(x));
  const canon = M => JSON.stringify([Object.keys(M.c).sort().map(k => [k, Object.entries(M.c[k]).sort()]), Object.keys(M.f).sort().map(k => [k, M.f[k]])]);
  const colDe = c => COLS.indexOf(c[0]), ligDe = c => +c.slice(1);
  const ancreDe = (M, c) => { const x = colDe(c), y = ligDe(c); for (const k in M.f) { const [w, h] = M.f[k], kx = colDe(k), ky = ligDe(k); if (x >= kx && x < kx + w && y >= ky && y < ky + h) return k; } return c; };
  // Rectangle sélectionné, élargi aux cases fusionnées qu'il touche.
  function rectSel() {
    let c1 = Math.min(colDe(mq.a), colDe(mq.b)), c2 = Math.max(colDe(mq.a), colDe(mq.b)), r1 = Math.min(ligDe(mq.a), ligDe(mq.b)), r2 = Math.max(ligDe(mq.a), ligDe(mq.b));
    for (let encore = true; encore;) { encore = false; for (const k in mq.m.f) { const [w, h] = mq.m.f[k], x = colDe(k), y = ligDe(k), x2 = x + w - 1, y2 = y + h - 1;
      if (x <= c2 && x2 >= c1 && y <= r2 && y2 >= r1 && (x < c1 || x2 > c2 || y < r1 || y2 > r2)) { c1 = Math.min(c1, x); c2 = Math.max(c2, x2); r1 = Math.min(r1, y); r2 = Math.max(r2, y2); encore = true; } } }
    return { c1, c2, r1, r2 };
  }
  function casesSel() { const R = rectSel(), cv = couvertes(mq.m), out = []; for (let r = R.r1; r <= R.r2; r++) for (let x = R.c1; x <= R.c2; x++) { const k = COLS[x] + r; if (!cv.has(k)) out.push(k); } return out; }
  const APPARENCE = ['bg', 'b', 'z', 'al', 'pli'];
  const apparence = d => { const o = {}; if (d) APPARENCE.forEach(k => { if (d[k] != null) o[k] = d[k]; }); return o; };
  const decrit = d => !d ? '' : d.k === 'e' ? d.t : d.k === 's' ? (POSTES[d.s] ? POSTES[d.s].nom : '?') : d.k === 'm' ? '↻ ' + (POSTES[d.s] ? POSTES[d.s].nom : '?') : d.k === 'a' ? '‹' + (CHAMPS[d.a] || '?') + '›' : d.k === 'v' ? 'VSAV n° ' + (d.i + 1) : 'saisie libre';
  const cleContenu = d => d.k + ':' + (d.k === 's' || d.k === 'm' ? d.s : d.k === 'a' ? d.a : d.k === 'v' ? d.i : '');
  const decompte = M => { const n = {}; Object.values(M.c).forEach(d => { const k = cleContenu(d); n[k] = (n[k] || 0) + 1; }); return n; };
  const piquetsAbsents = M => { const n = decompte(M); return Object.values(POSTES).filter(p => !n['s:' + p.id]); };
  // Identifiant d'une nouvelle case de saisie libre : sa saisie la suit si on la déplace.
  function idLibre(M, c) { const pris = new Set(Object.values(M.c).filter(d => d.k === 'x').map(d => d.id).concat(Object.values(RESP_LIBRE))); if (!pris.has(c)) return c; let n = 1; while (pris.has('x' + n)) n++; return 'x' + n; }
  function contenuNeuf(M, c, k, v) {
    const n = decompte(M), libre = (liste, pre) => liste.find(x => !n[pre + x]);
    if (k === 'e') return { k, t: '' };
    if (k === 's') return { k, s: v || (libre(Object.keys(POSTES), 's:') || Object.keys(POSTES)[0]) };
    if (k === 'm') return { k, s: v || Object.keys(POSTES)[0] };
    if (k === 'a') return { k, a: v || libre(Object.keys(CHAMPS), 'a:') || 'conges' };
    if (k === 'v') { const i = v != null ? +v : libre([0, 1, 2], 'v:'); return { k, i: i == null ? 0 : i }; }
    return { k: 'x', id: idLibre(M, c) };
  }
  function modif(fn) { mq.hist.push(JSON.stringify(mq.m)); if (mq.hist.length > 60) mq.hist.shift(); mq.frappe = false; fn(mq.m); rendre(); }
  function poser(c, k, v) { modif(M => { const ap = apparence(M.c[c]); if (k === 'o') { delete M.c[c]; return; } if (k === 'e' && !M.c[c]) ap.b = 1; M.c[c] = Object.assign(ap, contenuNeuf(M, c, k, v)); }); }
  const TYPES = [['o', 'Vide'], ['e', 'Libellé'], ['s', 'Piquet'], ['m', 'Reprise d’un piquet'], ['a', 'Champ automatique'], ['x', 'Saisie libre'], ['v', 'N° de VSAV']];
  const PALETTE = [['#ffcc99', 'saumon'], ['#fac090', 'orange clair'], ['#ffcc00', 'jaune'], ['#fff2a8', 'jaune pâle'], ['#c0c0c0', 'gris'], ['#e7e9ee', 'gris clair'], ['#c6e0b4', 'vert'], ['#bdd7ee', 'bleu'], ['#f4b6b0', 'rouge clair'], ['#d9c3e8', 'violet']];
  const GROSSEURS = [[.8, 'Petit'], [1, 'Normal'], [1.09, 'Moyen'], [1.455, 'Grand'], [2, 'Très grand'], [2.18, 'Maximum']];
  function grilleMasque() {
    const M = mq.m, cv = couvertes(M), S = new Set(casesSel()), act = M.c[mq.a], lien = act && (act.k === 's' || act.k === 'm') ? act.s : null; let h = `<div class="cadre"><table class="fg masque" id="masque">${COLGROUP}`;
    for (let r = 1; r <= NL; r++) {
      h += `<tr class="l${r}">`;
      for (let ci = 0; ci < 8; ci++) {
        const c = COLS[ci] + r; if (cv.has(c)) continue; const d = M.c[c];
        h += `<td class="k-${d ? d.k : 'o'}${d && d.pli ? ' pli' : ''}${S.has(c) ? ' sel' : ''}${c === mq.a ? ' prim' : ''}${lien && d && c !== mq.a && (d.k === 's' || d.k === 'm') && d.s === lien ? ' lie' : ''}"${attFusion(M, c)}${d ? styleCase(d) : ''} data-c="${c}" draggable="true" title="${c}${d ? ' — ' + esc(TYPES.find(t => t[0] === d.k)[1]) : ''}">${esc(decrit(d))}</td>`;
      }
      h += '</tr>';
    }
    return h + '</table></div>';
  }
  function editeurMasque() {
    const M = mq.m, d = M.c[mq.a], k = d ? d.k : 'o', S = casesSel(), n = decompte(M), R = rectSel();
    const opt = (l, v) => l.map(([x, t]) => `<option value="${esc(x)}" ${String(x) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
    const piquets = pre => Object.values(POSTES).map(p => [p.id, p.nom + (pre && n['s:' + p.id] ? ' ✓' : '')]);
    const detail = k === 'e' ? `<input id="mq-t" value="${esc(d.t)}" placeholder="Texte du libellé" title="{section} est remplacé par le numéro de la section">`
      : k === 's' ? `<select data-chg="mq-valeur" title="✓ : piquet déjà posé sur le masque">${opt(piquets(true), d.s)}</select>` : k === 'm' ? `<select data-chg="mq-valeur" title="Piquet repris : la case répète le nom de l’agent placé sur ce piquet">${opt(piquets(false).map(([x, t]) => [x, '↻ reprend : ' + t]), d.s)}</select>`
      : k === 'a' ? `<select data-chg="mq-valeur">${opt(Object.entries(CHAMPS).map(([x, t]) => [x, t + (CHAMPS_LISTE[x] ? ' — liste' : '')]), d.a)}</select>` : k === 'v' ? `<select data-chg="mq-valeur">${opt([0, 1, 2].map(i => [i, 'VSAV n° ' + (i + 1)]), d.i)}</select>` : '';
    const nomSel = S.length > 1 ? `${COLS[R.c1]}${R.r1}:${COLS[R.c2]}${R.r2}` : mq.a, fusion = !!M.f[mq.a] && S.length === 1;
    const absents = piquetsAbsents(M), doubles = Object.values(POSTES).filter(p => n['s:' + p.id] > 1);
    const puce = (pose, lib, cl = '') => `<span class="puce ${cl}" draggable="true" data-pose="${pose}" title="Glisser sur une case du masque">${esc(lib)}</span>`;
    return `<div class="outils mq-barre">
        <b class="mq-case" title="Case active">${nomSel}</b>
        <label>Contenu <select data-chg="mq-type">${opt(TYPES, k)}</select></label>${detail}
        <span class="sep"></span><span class="mq-fonds" title="Couleur de fond"><button class="pastille sans" data-act="mq-fond" data-bg="" title="Sans couleur">∅</button>${PALETTE.map(([c, t]) => `<button class="pastille${d && d.bg === c ? ' actif' : ''}" data-act="mq-fond" data-bg="${c}" style="background:${c}" title="${t}"></button>`).join('')}<input type="color" data-chg="mq-fond" value="${d && /^#[0-9a-f]{6}$/i.test(d.bg || '') ? d.bg : '#ffffff'}" title="Autre couleur"></span>
        <span class="sep"></span><button data-act="mq-gras" class="${d && d.b ? 'actif' : ''}" title="Gras"><b>G</b></button>
        <select data-chg="mq-taille" title="Taille du texte (un texte trop long est toujours réduit pour tenir dans la case)">${opt(GROSSEURS, d && d.z ? d.z : 1)}</select>
        <span class="bascule">${[['g', '⇤', 'À gauche'], ['', '↔', 'Centré'], ['d', '⇥', 'À droite']].map(([v, s, t]) => `<button data-act="mq-al" data-al="${v}" class="${d && (d.al || '') === v ? 'actif' : ''}" title="${t}">${s}</button>`).join('')}</span>
        <button data-act="mq-pli" class="${d && d.pli ? 'actif' : ''}" title="Texte sur plusieurs lignes">↵</button>
        <span class="sep"></span><button data-act="mq-fusion" ${S.length > 1 ? '' : 'disabled'} title="Fusionner les cases sélectionnées (Maj + clic pour en sélectionner plusieurs)">Fusionner</button><button data-act="mq-separer" ${fusion || S.some(c => M.f[c]) ? '' : 'disabled'}>Séparer</button>
      </div>
      <div class="outils"><button data-act="mq-annuler" ${mq.hist.length ? '' : 'disabled'} title="Ctrl + Z">↶ Annuler</button>
        <button data-act="mq-defaut" title="Reprendre le masque d’origine">Modèle d’origine</button>
        <select data-chg="mq-copier" title="Reprendre le masque d’une autre section"><option value="">Copier le masque de…</option>${[1, 2, 3, 4].filter(s => s !== etat.section).map(s => `<option value="${s}">la section ${s}</option>`).join('')}</select>
        <span class="aide">Clic : sélectionner · Maj + clic : étendre · glisser une case sur une autre : les échanger · Suppr : vider.</span><span class="pousse"></span>
        <button data-act="mq-abandon">Abandonner</button><button class="pr" data-act="mq-enregistrer">Enregistrer le masque</button></div>
      <div class="atelier mq" id="atelier-mq"><div class="centre">${grilleMasque()}</div>
        <aside class="listes reserve"><h2 class="tl">Masque de la section ${etat.section}</h2>
          <p class="note">Le masque s’applique aux feuilles de jour et de nuit de la section. Les gardes passées déjà enregistrées gardent leur présentation.</p>
          ${absents.length ? `<h3 class="avert">▲ Piquets absents du masque</h3><p class="note">Aucun agent ne pourra y être affecté. Glisser sur une case :</p><div>${absents.map(p => puce('s:' + p.id, p.nom, 'manque')).join('')}</div>` : '<h3 class="ok">✓ Tous les piquets sont posés</h3>'}
          ${doubles.length ? `<h3 class="avert">▲ Piquets posés plusieurs fois</h3><p class="note">${doubles.map(p => esc(p.nom)).join(', ')} — pour répéter un nom, utiliser « Reprise d’un piquet ».</p>` : ''}
          <h3>Champs automatiques</h3><p class="note">Une liste (congés, SPV…) remplit une ligne par case posée.</p>
          <div>${Object.keys(CHAMPS).map(a => puce('a:' + a, CHAMPS[a] + (n['a:' + a] ? (CHAMPS_LISTE[a] ? ` · ${n['a:' + a]} ligne(s)` : ' ✓') : ''), n['a:' + a] ? 'pose' : '')).join('')}${[0, 1, 2].map(i => puce('v:' + i, 'VSAV n° ' + (i + 1) + (n['v:' + i] ? ' ✓' : ''), n['v:' + i] ? 'pose' : '')).join('')}</div>
        </aside></div>`;
  }

  // Taille du texte adaptée à la case : un texte trop long est réduit jusqu'à tenir en entier (jamais agrandi).
  // La largeur du texte est mesurée exactement (au pixel près, un débordement minime suffit à le tronquer).
  function ajuster(racine = document) {
    if (!document.createRange) return;
    const plage = document.createRange(), toile = document.createElement('canvas').getContext('2d');
    racine.querySelectorAll('table.fg').forEach(table => {
      const base = parseFloat(getComputedStyle(table).fontSize) || 1;
      table.querySelectorAll('td').forEach(td => {
        if (td.classList.contains('v') || td.classList.contains('pli')) return; // cases vides, libellés sur deux lignes
        const z0 = +td.dataset.z || 1; td.style.fontSize = z0 === 1 ? '' : z0 + 'em'; // taille choisie dans le masque
        const t = td.querySelector('.pion') || td.querySelector('input') || td, champ = t.tagName === 'INPUT';
        if (!(champ ? t.value : t.textContent).trim()) return;
        const besoin = () => {
          if (champ) { const c = getComputedStyle(t); toile.font = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; return toile.measureText(t.value).width + 2; } // saisie : largeur calculée
          plage.selectNodeContents(t); return plage.getBoundingClientRect().width + 1;
        };
        const pad = e => { const c = getComputedStyle(e); return parseFloat(c.paddingLeft) + parseFloat(c.paddingRight); };
        // Un nom déplaçable occupe la case moins la croix de retrait ; les autres textes, toute la case.
        const place = () => t === td || champ ? t.clientWidth - pad(t) - (champ ? 0 : 1) : td.clientWidth - pad(td) - pad(t) - 15;
        for (let k = 0; k < 5; k++) {
          const b = besoin(), d = place(); if (d <= 0 || b <= d) break;
          const em = parseFloat(getComputedStyle(td).fontSize) / base * (d / b) * .97;
          td.style.fontSize = Math.max(.45, em).toFixed(3) + 'em'; if (em <= .45) break;
        }
      });
    });
  }

  /* ---------- étape 1 : présences ---------- */
  let remplOuvert = null; // professionnel dont on choisit le remplaçant
  const COMP_CSAT = { csatJ: 'csat_j', csatN: 'csat_n' };
  const peutCsat = (id, c) => { const a = agent(id); return !!a && a.statut === 'SPV' && a.comp.includes(c); };
  const candidatsOdg = () => etat.agents.filter(a => a.chef && a.statut === 'SPP' && a.section === etat.section); // les comptes de la section
  const optStatut = (liste, courant) => liste.map(s => `<option ${s === courant ? 'selected' : ''}>${s}</option>`).join('');
  function etape1() {
    const g = garde(), ligne = (a, liste, retirable) => {
      const s = g.pres[a.id], abs = !ST_GARDE.includes(s), r = agent(g.rempl[a.id]);
      const rempl = retirable ? '' : r ? `${r.comp.length ? '' : '<em class="sansc" title="À renseigner dans les paramètres de sa section : sans compétence, il n’apparaît dans aucune liste de la feuille">⚠ aucune compétence</em> '}<span class="rempl">↔ remplacé par <b>${esc(nomAff(r))}</b></span> <button class="lien" data-act="rempl-suppr" data-id="${a.id}">annuler</button>`
        : remplOuvert === a.id ? `<div class="rech rempl"><input type="search" id="rech-rempl" data-rech="rempl" placeholder="Remplaçant : premières lettres du nom…" autocomplete="off"><div class="sugg" id="sugg-rempl"></div></div><button class="lien" data-act="rempl-fermer">fermer</button>`
        : abs ? '' : `<button data-act="rempl-ouvrir" data-id="${a.id}" title="Un pompier d’une autre section tient la garde de cet agent : la feuille porte le nom du remplaçant, le piquet est compté au remplacé">Remplacement</button>`;
      return `<tr class="${abs ? 'abs' : ''}${r ? ' remplace' : ''}"><td class="nom">${esc(nomAff(a))}</td><td><span class="b b-${a.statut.toLowerCase()}">${a.statut}</span>${a.statut === 'SPP' ? `<span class="b">${a.section ? 'S' + a.section : 'sans section'}</span><span class="b">${a.regime}</span>` : ''}</td>
        <td><select class="st ${abs ? 'st-abs' : ''}" data-chg="pres" data-id="${a.id}">${optStatut(liste, s)}</select></td>
        <td class="comp">${a.comp.length ? a.comp.map(c => `<span>${COMP[c]}</span>`).join('') : `<em>⚠ aucune compétence — à renseigner dans ${a.statut === 'SPP' ? (gerable(a) ? '⚙ SPP de la section' : 'les paramètres de sa section') : '⚙ Volontaires'}</em>`}</td>
        <td class="fin-l">${retirable ? `<button class="lien" data-act="extra-suppr" data-id="${a.id}">retirer</button>` : rempl}</td></tr>`;
    };
    const recherche = (type, lib) => `<div class="rech"><input type="search" id="rech-${type}" data-rech="${type}" placeholder="${lib} : taper les premières lettres du nom…" autocomplete="off"><div class="sugg" id="sugg-${type}"></div></div>`;
    const tit = titulaires(), ext = extras(), renf = ext.filter(a => a.statut === 'SPP'), spv = ext.filter(a => a.statut === 'SPV');
    const nb = p => effectif().filter(a => present(a, p)).length;
    const table = l => `<table class="pres"><tbody>${l}</tbody></table>`;
    // Responsables de la garde, reportés sur la feuille (chef de groupe, officier de garde, CSAT jour et nuit).
    const choix = (champ, lib, opts, vide) => { const v = g.resp[champ] || ''; return `<label><span>${lib}</span><select data-chg="resp" data-champ="${champ}"><option value="">${opts.length ? '— choisir —' : vide}</option>${opts.map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`; };
    const ag = l => l.map(a => [a.id, nomAff(a)]);
    // CSAT : champ de recherche parmi les volontaires qui ont la compétence, comme pour l'ajout d'un SPV.
    const chercheCsat = (champ, lib) => { const a = agent(g.resp[champ]); return `<div class="champ"><span>${lib}</span>${a ? `<div class="choisi"><b>${esc(nomAff(a))}</b><button class="lien" data-act="resp-vider" data-champ="${champ}">changer</button></div>` : `<div class="rech"><input type="search" id="rech-${champ}" data-rech="${champ}" placeholder="premières lettres du nom…" autocomplete="off"><div class="sugg" id="sugg-${champ}"></div></div>`}</div>`; };
    const responsables = `<div class="resp-l"><section class="carte resp">${choix('cdg', 'Chef de groupe' + (peutMasque() ? ' <button class="lien" data-act="cdg-liste" title="Modifier la liste des chefs de groupe (commune aux quatre sections)">modifier la liste</button>' : ''), [...new Set(chefsGroupe().concat(g.resp.cdg || []))].map(n => [n, n]), 'liste vide')}${choix('odg', 'Officier de garde', ag(candidatsOdg()), 'aucun compte dans la section')}${chercheCsat('csatJ', 'CSAT jour')}${chercheCsat('csatN', 'CSAT nuit')}</section><button class="raz" data-act="pres-reinit" title="Bouton de test, absent de la version de production : remet tous les professionnels de la section en garde, retire les volontaires et les renforts, annule les remplacements, vide le chef de groupe, l’officier de garde et les CSAT">RAZ</button></div>`; // RAZ : pour les essais du prototype
    return `${responsables}<div class="resume"><div class="carte"><b>${nb('J')}</b>présents le jour</div><div class="carte"><b>${nb('N')}</b>présents la nuit</div><div class="carte"><b>${tit.filter(a => !ST_GARDE.includes(g.pres[a.id])).length}</b>absents de la section</div></div>
      <div class="deux" style="margin:0 0 12px">
        <section class="carte"><h2>Volontaires <small>${spv.length}</small></h2>${recherche('SPV', 'Ajouter un SPV')}${table(spv.map(a => ligne(a, ST_GARDE, true)).join(''))}</section>
        <section class="carte"><h2>SPP en renfort <small>${renf.length}</small></h2>${recherche('SPP', 'Ajouter un SPP')}${table(renf.map(a => ligne(a, ST_GARDE, true)).join(''))}</section>
      </div>
      <section class="carte"><h2>Professionnels de la section ${etat.section} <small>${tit.length} agents — liste fixe, modifiable dans ⚙ SPP de la section</small></h2>${table(tit.map(a => ligne(a, ST_GARDE.concat(ST_ABS), false)).join(''))}</section>`;
  }
  function suggestions(type, texte) {
    const q = norm(texte), g = garde(), box = $('sugg-' + type); if (!box) return;
    if (!q) { box.innerHTML = ''; return; }
    if (type === 'rempl') { // remplaçant : un professionnel d'une autre section, pas déjà en renfort ni remplaçant sur cette garde
      const pris = remplacants(), c = etat.agents.filter(a => a.statut === 'SPP' && !titulaire(a) && !g.extras.includes(a.id) && !pris.has(a.id) && norm(a.nom).startsWith(q)).slice(0, 8);
      box.innerHTML = c.map(a => `<button data-act="rempl-choix" data-id="${a.id}">${esc(nomAff(a))}<small>SPP${a.section ? ' · section ' + a.section : ''}</small></button>`).join('') || `<div class="vide">Aucun professionnel d’une autre section ne commence par « ${esc(q)} »</div>`;
      return;
    }
    if (COMP_CSAT[type]) { // CSAT jour ou nuit : volontaires qui ont la compétence
      const c = etat.agents.filter(a => peutCsat(a.id, COMP_CSAT[type]) && norm(a.nom).startsWith(q)).slice(0, 8);
      box.innerHTML = c.map(a => `<button data-act="resp-choix" data-champ="${type}" data-id="${a.id}">${esc(nomAff(a))}<small>SPV</small></button>`).join('') || `<div class="vide">Aucun volontaire avec la compétence ${COMP[COMP_CSAT[type]]} ne commence par « ${esc(q)} »</div>`;
      return;
    }
    const pris = remplacants(), cand = etat.agents.filter(a => a.statut === type && !titulaire(a) && !g.extras.includes(a.id) && !pris.has(a.id) && norm(a.nom).startsWith(q)).slice(0, 8);
    const existe = etat.agents.some(a => norm(a.nom) === q && a.statut === type);
    box.innerHTML = cand.map(a => `<button data-act="extra-ajout" data-id="${a.id}">${esc(nomAff(a))}<small>${a.statut}${a.section ? ' · section ' + a.section : ''}</small></button>`).join('')
      + (q.length >= 2 && !existe ? `<button class="creer" data-act="extra-creer" data-type="${type}" data-nom="${esc(q)}">+ Créer « ${esc(q)} » comme ${type} (saisie à la main)</button>` : '');
  }

  /* ---------- étape 2 : remplissage par glisser-déposer ---------- */
  function listeHTML([titre, comp, fam]) {
    const aff = garde().aff[per], tous = slotsDe(comp), ids = new Set(tous.map(p => p.id)), poses = piquetsPoses(), slots = tous.filter(p => poses.has(p.id)); // seuls les piquets posés sur le masque reçoivent un agent
    // Piquet pourvu : la liste se réduit à son titre grisé.
    if (slots.length && slots.every(p => aff[p.id])) return `<div class="liste pourvu" title="Piquet pourvu — retirer l’agent de la feuille pour rouvrir la liste"><h3><span>${titre}</span><small>✓ ${esc(slots.map(p => nomTenu(agent(aff[p.id]))).join(', '))}</small></h3></div>`;
    const libres = effectif().filter(a => present(a, per) && peut(aptitudes(a), comp) && !posteDe(a.id, per)); // compétences de celui qui tient la garde
    const dansListe = p => fam === 'san' ? p.fam === 'san' : ids.has(p.id) || !!(p.pour && p.pour.some(x => comp.includes(x)));
    const cpt = new Map(libres.map(a => [a.id, compteur(tenant(a), dansListe)])), c = a => cpt.get(a.id) == null ? -1 : cpt.get(a.id);
    // SPP de la section, puis renforts, puis SPV ; dans chaque groupe le compteur le plus élevé en haut, « jamais » en bas.
    libres.sort((x, y) => groupe(x) - groupe(y) || c(y) - c(x) || x.nom.localeCompare(y.nom));
    const tete = libres.length ? groupe(libres[0]) : -1, max = Math.max(0, ...libres.filter(a => groupe(a) === tete).map(c));
    const NOMG = ['SPP', 'SPP renforts', 'SPV']; let courant = -1, h = '';
    libres.forEach(a => {
      const gr = groupe(a), n = cpt.get(a.id); if (gr !== courant) { courant = gr; h += `<div class="grp">${NOMG[gr]}</div>`; }
      const info = n == null ? 'jamais tenu ce piquet' : n === 1 ? 'tenait ce piquet à sa dernière garde' : n + ' gardes depuis son dernier passage ' + (fam === 'san' ? 'au sanitaire' : 'sur ce piquet');
      h += `<div class="it g${gr} ${gr === tete && max > 0 && n === max ? 'top' : ''}" draggable="true" data-agent="${a.id}" data-comp="${comp.join()}" title="${esc(nomTenu(a) + (tenant(a) !== a ? ' remplace ' + nomAff(a) + ' (le piquet sera compté au remplacé)' : '') + ' — ' + info + ' · double-clic : affecter')}"><span>${esc(nomTenu(a))}${tenant(a) !== a ? ' ↔' : ''}</span><i>${n == null ? '<em>jamais</em>' : `<b>${n}</b>`}${fam === 'san' ? ` · ${pct(ratio(tenant(a)))}` : ''}</i></div>`;
    });
    return `<div class="liste fam-${fam}"><h3><span>${titre}</span><small>${libres.length}</small></h3><div class="corps">${h || '<div class="vide">personne</div>'}</div></div>`;
  }
  function controles() {
    const g = garde(), out = [], poses = piquetsPoses(), hors = Object.values(POSTES).filter(s => !poses.has(s.id));
    const vac = Object.values(POSTES).filter(s => poses.has(s.id) && !g.aff[per][s.id]);
    if (hors.length) out.push(`<li class="avert"><span>▲</span>Piquet(s) absent(s) du masque de la feuille : ${hors.map(s => esc(s.nom)).join(', ')}</li>`);
    if (vac.length) out.push(`<li class="avert"><span>▲</span>${vac.length} poste(s) vacant(s) : ${vac.map(s => esc(s.nom)).join(', ')}</li>`);
    effectif().forEach(a => { const j = posteDe(a.id, 'J'), n = posteDe(a.id, 'N'); if (a.statut === 'SPP' && j && n && (j.fam === 'inc' || j.fam === 'epc') && n.fam === 'san') out.push(`<li class="avert"><span>▲</span>${esc(nomAff(a))} : incendie le jour puis sanitaire la nuit</li>`); });
    const libres = effectif().filter(a => present(a, per) && !posteDe(a.id, per));
    for (const k in g.aff[per]) { const s = POSTES[k], a = agent(g.aff[per][k]); if (s && a && !peut(aptitudes(a), s.comp)) out.push(`<li class="avert"><span>▲</span>${esc(nomTenu(a))} placé en « ${esc(s.nom)} » sans la compétence ${esc(nomComps(s.comp))}</li>`); }
    effectif().forEach(a => { const t = tenant(a); if (t !== a && present(a, per) && !t.comp.length) out.push(`<li class="avert"><span>▲</span>${esc(nomAff(t))} (remplaçant de ${esc(nomAff(a))}) n’a aucune compétence renseignée : il n’apparaît dans aucune liste</li>`); });
    if (libres.length) out.push(`<li class="info"><span>i</span>${libres.length} agent(s) présent(s) non placé(s)</li>`);
    return out.join('') || '<li class="ok"><span>✓</span>Tous les postes sont pourvus</li>';
  }
  function etape2() {
    const nbP = effectif().filter(a => present(a, per)).length;
    const aide = `Glissez un nom sur la feuille, ou double-cliquez dessus pour l’affecter à son piquet. Sur la feuille, glisser un nom le recopie dans une autre case (il y remplace le nom en place) ; clic droit pour le retirer.${per === 'N' ? ' Feuille de jour reprise, sans les agents de 12 h jour.' : ''}`;
    return `<div class="outils ligne">
        <span class="bascule"><button data-act="per" data-per="J" class="${per === 'J' ? 'actif' : ''}">Feuille de jour</button><button data-act="per" data-per="N" class="${per === 'N' ? 'actif' : ''}">Feuille de nuit</button></span>
        <span class="aide" title="${esc(aide)}">${nbP} présents · ${aide}</span>
        ${per === 'N' ? '<button data-act="copier" title="Recopie dans les cases vides de la nuit les agents du jour encore présents la nuit, ainsi que les saisies libres">Recopier le jour sur la nuit</button>' : ''}
        ${peutMasque() ? '<button data-act="masque" title="Déplacer les champs, modifier les libellés et les couleurs de la feuille de la section">✎ Modifier le masque</button>' : ''}
        <button data-act="vider">Vider la feuille</button></div>
      <div class="atelier" id="atelier">
        <aside class="listes" data-zone="listes"><h2 class="tl">Incendie <small>gardes depuis le dernier passage sur le piquet — le plus élevé en haut, sur fond jaune</small></h2><div class="cols">${LISTES_G.map(listeHTML).join('')}</div></aside>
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
    const g = garde(), poses = piquetsPoses(), vac = p => Object.values(POSTES).filter(s => poses.has(s.id) && !g.aff[p][s.id]).length;
    const nv = versions(g).length, ev = etatVersion(), modif = g.enregistree && ev === 'modifiee';
    return `<div class="outils"><span class="etat ${g.enregistree && !modif ? 'oui' : 'non'}">${modif ? `● Feuille modifiée depuis la V${nv} — à enregistrer pour créer la V${nv + 1}` : g.enregistree ? `✓ Garde enregistrée dans la base${nv ? ' — V' + nv : ''} — les répartitions en tiennent compte` : 'Garde non enregistrée'}</span>
        <span class="aide">Postes vacants : ${vac('J')} le jour, ${vac('N')} la nuit</span><span class="pousse"></span>
        <button data-act="imprimer">Imprimer les feuilles de jour et nuit</button><button data-act="imprimer" data-per="J">Imprimer la feuille de jour</button><button data-act="imprimer" data-per="N">Imprimer la feuille de nuit</button>
        <button class="pr" data-act="enregistrer">${modif ? 'Enregistrer la V' + (nv + 1) : g.enregistree ? 'Enregistrer à nouveau' : 'Enregistrer dans la base'}</button>
        ${nv ? '<button data-act="histo-garde" title="Consulter les versions enregistrées de cette garde">Versions (' + nv + ')</button>' : ''}
        ${g.enregistree ? '<button data-act="suivante">Préparer la garde suivante ▶</button>' : ''}</div>
      <div class="fin"><div><section class="carte apercu">${feuilleHTML('J', false)}</section><section class="carte apercu">${feuilleHTML('N', false)}</section></div>
      <section class="carte"><h2>Répartition du sanitaire ${g.enregistree ? '' : '<small>si cette garde est enregistrée</small>'}</h2>${repartitionHTML()}</section></div>`;
  }

  /* ---------- versions d'une garde et historique ----------
     Chaque enregistrement qui change la feuille en fige une version dans la garde : g.versions = [{ v, le, par, mq, J, N }].
     J et N sont les textes de la feuille, case par case ({ case: texte }), tels qu'ils ont été édités : une version ne dépend donc plus
     des agents (renommés, supprimés…) ni des saisies ultérieures. mq est le masque de la feuille à ce moment (archivé). */
  function textes(p) {
    const g = garde(), P = plan(p), T = {};
    for (const c in P) { const s = P[c], a = s.slot ? agent(g.aff[p][s.slot]) : s.libre ? agent(g.aff[p]['@' + s.libre]) : null;
      const t = s.slot ? nomTenu(a) : s.vsav != null ? 'VSAV ' + s.t : s.libre ? (a ? nomTenu(a) : g.libre[p][s.libre] || '') : s.t;
      if (t != null && String(t) !== '') T[c] = String(t); }
    return T;
  }
  const figer = () => ({ mq: masque().id, J: textes('J'), N: textes('N') });
  const contenuVersion = v => JSON.stringify([v.mq, v.J, v.N]);
  const versions = g => (g && Array.isArray(g.versions) ? g.versions : []);
  const masqueVersion = v => v.mq === 'defaut' ? MASQUE_DEFAUT : (etat.masquesArch && etat.masquesArch[v.mq]) || MASQUE_DEFAUT;
  // État de la garde affichée par rapport à sa dernière version : null (jamais figée), 'a-jour' ou 'modifiee'.
  function etatVersion() { const l = versions(etat.gardes[cle()]); return !l.length ? null : contenuVersion(l[l.length - 1]) === contenuVersion(figer()) ? 'a-jour' : 'modifiee'; }
  function versionner(g) {
    const f = figer(), l = g.versions = versions(g), M = masque();
    if (M.id !== 'defaut') (etat.masquesArch = etat.masquesArch || {})[M.id] = M;
    if (l.length && contenuVersion(l[l.length - 1]) === contenuVersion(f)) return false;
    l.push(Object.assign({ v: l.length + 1, le: new Date().toISOString(), par: nomAff(moi()) }, f)); return true;
  }
  // Feuille d'une version, en lecture seule ; « avant » : version précédente, dont les cases modifiées sont signalées.
  function feuilleFigee(ver, p, avant) {
    const M = masqueVersion(ver), T = ver[p] || {}, A = avant ? avant[p] || {} : null, cv = couvertes(M), CL = { e: 'eti', v: 'eti', a: 'auto', m: 'auto', s: 'slot', x: 'libre' };
    let h = `<div class="cadre"><table class="fg">${COLGROUP}`;
    for (let r = 1; r <= NL; r++) {
      h += `<tr class="l${r}">`;
      for (let ci = 0; ci < 8; ci++) {
        const c = COLS[ci] + r; if (cv.has(c)) continue; const d = M.c[c], att = attFusion(M, c);
        if (!d) { h += `<td class="v"${att}></td>`; continue; }
        const chg = A && (T[c] || '') !== (A[c] || '') && d.k !== 'e';
        h += `<td class="${CL[d.k] || ''}${d.pli ? ' pli' : ''}${chg ? ' chg' : ''}"${att}${styleCase(d)}${chg ? ` title="Version précédente : ${esc(A[c] || '(vide)')}"` : ''}>${esc(T[c] || '')}</td>`;
      }
      h += '</tr>';
    }
    return h + '</table></div>';
  }
  let histAn = null, histDate = null, histVer = null; // année du calendrier, garde choisie, version affichée (null = la dernière)
  const aLaDate = (d, fn) => { const sv = etat.date; etat.date = d; try { return fn(); } finally { etat.date = sv; } };
  const quand = le => { const d = new Date(le); return isNaN(d) ? '' : d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
  // Maquette (données fictives) : les gardes de l'historique de départ n'existent que dans le journal ; on en reconstitue la feuille à la demande.
  const DEMO_HISTO = !SRV && !REEL;
  function gardeDemo(d) {
    const s = etat.section, g = { pres: {}, extras: [], aff: { J: {}, N: {} }, libre: { J: {}, N: {} }, resp: {}, rempl: {}, enregistree: true, le: d + 'T07:00:00', mq: 'defaut' }; let n = 0;
    etat.agents.forEach(a => { const e = (etat.journal[a.id] || []).find(x => x.d === d && x.s === s), st = e && e.n ? 'Garde 24 h' : 'Garde jour';
      if (titulaire(a, s)) g.pres[a.id] = e ? st : 'Congés'; else if (e) { g.extras.push(a.id); g.pres[a.id] = st; }
      if (e) { n++; if (POSTES[e.J]) g.aff.J[e.J] = a.id; if (e.n && POSTES[e.N]) g.aff.N[e.N] = a.id; } });
    return n ? g : null;
  }
  // Versions de la garde du jour « d » de la section affichée ; une garde enregistrée avant l'historique reçoit sa V1 à la première consultation.
  function versionsDu(d) {
    const k = etat.section + '|' + d; let g = etat.gardes[k];
    if (!g && DEMO_HISTO && d < aujourdhui()) { g = gardeDemo(d); if (g) etat.gardes[k] = g; }
    if (g && g.enregistree && !versions(g).length) { aLaDate(d, () => { g = garde(); g.versions = [Object.assign({ v: 1, le: g.le || d + 'T07:00:00', par: '' }, figer())]; }); sauver(false); }
    return versions(g);
  }
  function historiqueHTML() {
    const auj = aujourdhui(), an = histAn || auj.slice(0, 4), s = etat.section;
    if (histDate && sectionDeGarde(histDate) !== s) { histDate = null; histVer = null; }
    const demo = new Set(); if (DEMO_HISTO) for (const id in etat.journal) etat.journal[id].forEach(e => { if (e.s === s) demo.add(e.d); });
    const nbV = d => { const g = etat.gardes[s + '|' + d]; return g ? versions(g).length || (g.enregistree ? 1 : 0) : demo.has(d) && d < auj ? 1 : 0; };
    let nbG = 0, nbE = 0;
    const mois = m => {
      const mm = String(m + 1).padStart(2, '0'), n1 = numJour(`${an}-${mm}-01`), nb = new Date(Date.UTC(+an, m + 1, 0)).getUTCDate(), dec = (new Date(n1 * 864e5).getUTCDay() + 6) % 7;
      let h = `<div class="mois"><h3>${new Date(n1 * 864e5).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' })}</h3><div class="jours">${'LMMJVSD'.split('').map(x => `<i>${x}</i>`).join('')}${'<span></span>'.repeat(dec)}`;
      for (let j = 1; j <= nb; j++) {
        const d = `${an}-${mm}-${String(j).padStart(2, '0')}`;
        if (sectionDeGarde(d) !== s) { h += `<span class="${d === auj ? 'auj' : ''}">${j}</span>`; continue; }
        const n = nbV(d); nbG++; if (n) nbE++;
        h += `<button data-act="histo-date" data-d="${d}" class="${n ? 'enr' : d > auj ? 'futur' : 'sans'}${d === histDate ? ' sel' : ''}${d === auj ? ' auj' : ''}" title="${esc(dateLongue(d))} — ${n ? (n > 1 ? n + ' versions enregistrées' : 'feuille enregistrée') : d > auj ? 'garde à venir' : 'aucune feuille enregistrée'}">${j}${n > 1 ? `<sup>${n}</sup>` : ''}</button>`;
      }
      return h + '</div></div>';
    };
    const cal = [...Array(12).keys()].map(mois).join('');
    let fiche = '<p class="note">Cliquer sur une date de garde du calendrier pour afficher la ou les feuilles de garde éditées ce jour-là.</p>';
    if (histDate) {
      const l = versionsDu(histDate), i = l.length ? Math.min(histVer == null ? l.length - 1 : histVer, l.length - 1) : -1, v = l[i], av = i > 0 ? l[i - 1] : null;
      const ouvrir = `<button data-act="histo-ouvrir" title="Afficher cette garde dans l’application${l.length ? ' : toute modification enregistrée créera la V' + (l.length + 1) : ''}">${l.length ? 'Modifier cette garde' : 'Préparer cette garde'}</button>`;
      fiche = `<h2>Garde du ${esc(dateLongue(histDate))} <small>section ${s}</small></h2>` + (!v ? `<p class="note">Aucune feuille de garde n’a été enregistrée pour cette date.</p><div class="outils">${ouvrir}</div>`
        : `<div class="outils versions"><span class="bascule">${l.map((x, k) => `<button data-act="histo-ver" data-i="${k}" class="${k === i ? 'actif' : ''}" title="Enregistrée le ${esc(quand(x.le))}${x.par ? ' par ' + esc(x.par) : ''}">V${x.v}</button>`).join('')}</span>
            <span class="aide"><b>V${v.v}</b>${i === l.length - 1 ? (l.length > 1 ? ' · version en vigueur' : '') : ' · ancienne version, remplacée par la V' + l[i + 1].v} · enregistrée le ${esc(quand(v.le))}${v.par ? ' par ' + esc(v.par) : ''}${av ? ` · <span class="leg-chg">cases modifiées depuis la V${av.v}</span>` : ''}</span>
            <span class="pousse"></span><button data-act="histo-imprimer">Imprimer jour et nuit</button><button data-act="histo-imprimer" data-per="J">Jour</button><button data-act="histo-imprimer" data-per="N">Nuit</button>${ouvrir}</div>
          <div class="histo-feuilles"><section class="apercu">${feuilleFigee(v, 'J', av)}</section><section class="apercu">${feuilleFigee(v, 'N', av)}</section></div>`);
    }
    return `<div class="histo"><section class="carte cal"><div class="outils"><h2 style="margin:0">Historique</h2><span class="pousse"></span><button data-act="histo-an" data-an="${+an - 1}" title="Année précédente">◀</button><b>${an}</b><button data-act="histo-an" data-an="${+an + 1}" title="Année suivante">▶</button></div>
        <p class="note">Gardes de la section ${s} en ${an} : ${nbE} feuille(s) enregistrée(s) sur ${nbG} garde(s).</p><div class="annee">${cal}</div>
        <p class="note legende"><span class="enr">12</span> feuille enregistrée <span class="enr">12<sup>2</sup></span> plusieurs versions <span class="sans">12</span> garde sans feuille <span class="futur">12</span> garde à venir</p></section>
      <section class="carte fiche-histo">${fiche}</section></div>`;
  }

  /* ---------- statistiques : tableau « Général » du classeur et historique par agent ---------- */
  let vue = null, statAn = null, statAgent = null, statTri = { col: null, sens: 1 };
  // Statistiques visibles : les professionnels de sa section et les volontaires, pas les professionnels des autres sections.
  const visibleStat = a => !!a && (titulaire(a) || a.statut === 'SPV');
  const ORDRE = ['san', 'vlm', 'inc', 'epc'];
  function ficheHTML(a, an) {
    const l = (etat.journal[a.id] || []).filter(e => e.d.startsWith(an)).reverse(), c = comptes(l);
    const piquet = (la, s) => !la ? '<span class="doux">—</span>' : piquetDe(s) ? `<span class="pq fam-${piquetDe(s).fam}">${esc(piquetDe(s).nom)}</span>` : '<span class="doux">sans piquet</span>';
    return `<h2>${esc(nomAff(a))} <small>${a.statut}${a.section ? ' · section ' + a.section : ''}</small></h2>
      <p class="note">Compteurs : nombre de gardes où l’agent était présent depuis son dernier passage, avant la garde du ${dateCourte(etat.date)}. 1 = il y était à sa dernière garde.</p>
      <div class="tuiles">${['san', 'epc', 'vlm', 'inc'].map(f => { const n = compteur(a, p => p.fam === f); return `<div class="tuile fam-${f}"><b>${n == null ? '—' : n}</b>${FAMS[f]}${n == null ? '<small>jamais</small>' : ''}</div>`; }).join('')}</div>
      <p class="note">Année ${an} : ${l.length} garde(s), dont ${c.tot} avec un piquet de jour · ratio sanitaire <b>${c.tot ? pct(c.san / c.tot) : '—'}</b></p>
      <div class="defile"><table class="stat histo"><thead><tr><th>Date</th><th>Section</th><th>Piquet de jour</th><th>Piquet de nuit</th></tr></thead>
      <tbody>${l.map(e => `<tr><td>${dateCourte(e.d)}${e.r ? ` <small title="Garde tenue par un remplaçant, comptée à l’agent remplacé">↔ ${esc(e.r)}</small>` : ''}</td><td>S${e.s}</td><td>${piquet(e.j, e.J)}</td><td>${piquet(e.n, e.N)}</td></tr>`).join('') || '<tr><td colspan="4">Aucune garde enregistrée cette année.</td></tr>'}</tbody></table></div>`;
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
    const table = l => `<table class="stat"><thead><tr>${COLS.map(([k, t]) => `<th data-act="stat-tri" data-col="${k}" class="${statTri.col === k ? 'tri' : ''}" title="Trier par cette colonne">${t}${statTri.col === k ? (statTri.sens > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>${trier(l.map(calc)).map(ligne).join('') || '<tr><td colspan="8">Aucun agent.</td></tr>'}</tbody></table>`;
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
    const l = listeParam().filter(a => !q || norm(nomAff(a)).includes(q));
    return l.map(a => `<tr><td><input class="nom" data-chg="ag" data-champ="nom" data-id="${a.id}" value="${esc(a.nom)}" placeholder="NOM"></td>
      <td>${sel(GRADES, a.grade, `data-chg="ag" data-champ="grade" data-id="${a.id}"`)}</td>
      ${spp ? `<td>${sel(a.chef || u.admin ? [1, 2, 3, 4].concat(a.chef ? [] : ['—']) : [u.section, '—'], a.section || '—', `data-chg="ag" data-champ="section" data-id="${a.id}" title="${a.chef ? 'Section de rattachement : en changer fait passer cet agent, et son compte, dans l’autre section' : 'Section de rattachement'}"`)}</td><td>${sel(a.id === u.id ? FONCTIONS : ['—'].concat(FONCTIONS), a.fonction || '—', `class="${a.chef ? 'fct' : ''}" data-chg="ag" data-champ="fonction" data-id="${a.id}" title="Une fonction donne un compte de connexion (identifiant : nom)"`)}</td><td>${sel(['24H', '12H'], a.regime, `data-chg="ag" data-champ="regime" data-id="${a.id}"`)}</td>` : ''}
      <td class="cases">${Object.keys(compsDe(a)).map(c => `<label><input type="checkbox" data-chg="ag-comp" data-id="${a.id}" data-comp="${c}" ${a.comp.includes(c) ? 'checked' : ''}>${COMP[c]}</label>`).join('')}</td>
      <td>${a.chef ? (SRV && u.admin ? `<button class="lien" data-act="mdp-compte" data-id="${a.id}" title="Définir le mot de passe de ce compte">mot de passe</button>${comptesAvec && !comptesAvec.includes(a.id) ? ' <em class="sansc" title="Ce compte ne peut pas encore se connecter">⚠ aucun</em>' : ''}` : '') : `<button class="lien" data-act="ag-suppr" data-id="${a.id}" title="Supprimer cet agent">supprimer</button>`}</td></tr>`).join('') || `<tr><td colspan="${spp ? 7 : 4}">Aucun agent ne correspond.</td></tr>`;
  }
  function rendreAgents() {
    const d = dlg(), c = d.querySelector('.defile'), y = c.scrollTop, u = moi(), n = listeParam().length;
    d.querySelector('tbody').innerHTML = agentsLignes(); c.scrollTop = y;
    d.querySelector('.ag-nb').textContent = fenetre === 'SPP' ? `${n} agents` : `${n} agents · toutes sections`;
    const titre = d.querySelector('.ag-sec'); if (titre) titre.textContent = u.section;
  }
  function ouvrirParam(type) { if (!moi()) return; if (SRV && moi().admin) api('GET', '/api/comptes').then(r => { comptesAvec = r.avec; if (dlg().open) rendreAgents(); }).catch(() => {}); fenetre = type; filtre = ''; dlg().querySelector('.ag-filtre').value = ''; rendreAgents(); dlg().showModal(); }

  /* ---------- rendu général ---------- */
  const NOM_APP = SRV ? 'prototype v1' : 'maquette 2';
  if (SRV) document.title = 'Feuille de garde · ' + NOM_APP;
  const ETAPES = ['Présences', 'Feuille de garde', 'Impression et enregistrement'];
  function rendre() {
    const u = pret ? moi() : null;
    if (!u) {
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      $('tete').innerHTML = `<a class="logo">Feuille de garde <small>${NOM_APP}</small></a>`; $('etapes').innerHTML = ''; $('pied').innerHTML = '';
      $('contenu').innerHTML = pret ? loginHTML() : '<p class="note" style="margin:40px;text-align:center">Chargement…</p>'; document.body.className = 'connexion'; return;
    }
    if (etat.section !== u.section) { etat.section = u.section; etat.date = prochaineGarde(u.section); etat.etape = 1; } // la feuille est toujours celle de la section du compte connecté
    if (mq && (!peutMasque(u) || mq.section !== etat.section)) mq = null;
    purgerLibres();
    const g = garde(), ecartJ = numJour(etat.date) - numJour(aujourdhui());
    $('tete').innerHTML = `<a class="logo">Feuille de garde <small>${NOM_APP}</small></a>
      ${u.admin ? `<select class="sect" data-chg="adm-section" title="Section affichée">${[1, 2, 3, 4].map(n => `<option value="${n}" ${n === etat.section ? 'selected' : ''}>Section ${n}</option>`).join('')}</select>` : `<span class="b sect">Section ${etat.section}</span>`}
      <span class="date"><button data-act="prec" title="Garde précédente">◀</button><strong>${esc(dateLongue(etat.date))}</strong><button data-act="suiv" title="Garde suivante">▶</button>
      <small>${ecartJ === 0 ? "aujourd'hui" : ecartJ > 0 ? 'dans ' + ecartJ + ' j' : 'il y a ' + (-ecartJ) + ' j'}${g.enregistree ? ' · enregistrée' : ''}</small></span>
      <span class="pousse"></span><button data-act="histo" class="${vue === 'histo' ? 'actif' : ''}" title="Calendrier des gardes de la section et feuilles de garde enregistrées, avec leurs versions">Historique</button><button data-act="stats" class="${vue === 'stats' ? 'actif' : ''}" title="Tableau général de l’année, ratios et historique par agent">Statistiques</button><button data-act="param" data-type="SPP" title="Paramétrage : professionnels de la section ${etat.section}">⚙ SPP de la section</button><button data-act="param" data-type="SPV" title="Paramétrage : tous les volontaires">⚙ Volontaires</button>
      <span class="qui">${esc(nomAff(u))}<small>${esc(u.fonction.toLowerCase())} · section ${u.section}${SRV ? ' · <button class="lien" data-act="mdp" title="Changer mon mot de passe">mot de passe</button>' : ''}</small></span>${SRV ? `<span class="sync ${etatSync}" id="sync" title="État de l’enregistrement sur le serveur">${LIB_SYNC[etatSync]}</span>` : ''}<button data-act="deconnexion">Déconnexion</button>`;
    $('etapes').innerHTML = ETAPES.map((t, i) => `<button data-act="etape" data-n="${i + 1}" class="${!vue && etat.etape === i + 1 ? 'actif' : ''}">${t}</button>`).join('');
    if (vue === 'histo') { $('contenu').innerHTML = historiqueHTML(); $('pied').innerHTML = ''; document.body.className = 'vue-histo'; ajuster(); return; }
    if (vue === 'stats') { $('contenu').innerHTML = statsHTML(); $('pied').innerHTML = ''; document.body.className = 'vue-stats'; return; }
    $('contenu').innerHTML = etat.etape === 1 ? etape1() : etat.etape === 2 ? (mq ? editeurMasque() : etape2()) : etape3();
    $('pied').innerHTML = (etat.etape > 1 ? `<button data-act="etape" data-n="${etat.etape - 1}">◀ ${ETAPES[etat.etape - 2]}</button>` : '<span></span>') + (etat.etape < 3 ? `<button class="pr" data-act="etape" data-n="${etat.etape + 1}">${ETAPES[etat.etape]} ▶</button>` : '<span></span>');
    document.body.className = 'etape' + etat.etape; ajuster();
  }

  /* ---------- actions ---------- */
  const actions = {
    prec: () => { etat.date = plus(etat.date, -4); sauver(); },
    suiv: () => { etat.date = plus(etat.date, 4); sauver(); },
    suivante: () => { etat.date = plus(etat.date, 4); etat.etape = 1; sauver(); },
    etape: d => { vue = null; etat.etape = +d.n; if (etat.etape === 3) preparerNuit(); sauver(); window.scrollTo(0, 0); },
    stats: () => { vue = vue === 'stats' ? null : 'stats'; rendre(); window.scrollTo(0, 0); },
    histo: () => { vue = vue === 'histo' ? null : 'histo'; if (vue) histAn = (histDate || aujourdhui()).slice(0, 4); rendre(); window.scrollTo(0, 0); },
    'histo-garde': () => { vue = 'histo'; histDate = etat.date; histAn = etat.date.slice(0, 4); histVer = null; rendre(); window.scrollTo(0, 0); },
    'histo-an': d => { if (/^\d{4}$/.test(d.an)) { histAn = d.an; rendre(); } },
    'histo-date': d => { if (/^\d{4}-\d\d-\d\d$/.test(d.d) && sectionDeGarde(d.d) === etat.section) { histDate = d.d; histVer = null; rendre(); } },
    'histo-ver': d => { histVer = +d.i; rendre(); },
    'histo-ouvrir': () => { if (!histDate) return; etat.date = histDate; vue = null; etat.etape = versions(etat.gardes[cle()]).length ? 2 : 1; sauver(); window.scrollTo(0, 0); },
    'histo-imprimer': d => {
      const l = histDate ? versionsDu(histDate) : [], v = l[Math.min(histVer == null ? l.length - 1 : histVer, l.length - 1)]; if (!v) return;
      const z = $('impression'); z.innerHTML = [...(d.per || 'JN')].map(p => `<div class="page">${feuilleFigee(v, p)}</div>`).join('');
      z.classList.add('mesure'); ajuster(z); z.classList.remove('mesure'); window.print();
    },
    'stat-agent': d => { if (visibleStat(agent(d.id))) { statAgent = d.id; rendre(); } },
    'stat-tri': d => { statTri = statTri.col === d.col ? { col: d.col, sens: -statTri.sens } : { col: d.col, sens: d.col === 'nom' ? 1 : -1 }; rendre(); },
    'stat-an': (d, el) => { statAn = el.value; rendre(); },
    per: d => { per = d.per; if (per === 'N') preparerNuit(); sauver(); },
    'adm-section': (d, el) => { const u = moi(); if (u && u.admin && [1, 2, 3, 4].includes(+el.value)) { u.section = +el.value; vue = null; sauver(); } },
    resp: (d, el) => {
      const g = garde(), v = el.value, ok = { cdg: () => chefsGroupe().includes(v) || v === g.resp.cdg, odg: () => candidatsOdg().some(a => a.id === v), csatJ: () => peutCsat(v, 'csat_j'), csatN: () => peutCsat(v, 'csat_n') }[d.champ];
      if (ok) { g.resp[d.champ] = v && ok() ? v : ''; sauver(); }
    },
    'resp-choix': d => { const c = COMP_CSAT[d.champ]; if (c && peutCsat(d.id, c)) { garde().resp[d.champ] = d.id; sauver(); } },
    'resp-vider': d => { if (COMP_CSAT[d.champ]) { garde().resp[d.champ] = ''; sauver(); const i = $('rech-' + d.champ); if (i) i.focus(); } },
    'rempl-ouvrir': d => { const a = agent(d.id); if (a && titulaire(a)) { remplOuvert = a.id; rendre(); const i = $('rech-rempl'); if (i) i.focus(); } },
    'rempl-fermer': () => { remplOuvert = null; rendre(); },
    'rempl-choix': d => { const g = garde(), a = agent(remplOuvert), r = agent(d.id); if (a && titulaire(a) && ST_GARDE.includes(g.pres[a.id]) && r && r.statut === 'SPP' && !titulaire(r) && !g.extras.includes(r.id) && !remplacants().has(r.id)) { g.rempl[a.id] = r.id; remplOuvert = null; nettoyer(); sauver(); } },
    'rempl-suppr': d => { delete garde().rempl[d.id]; nettoyer(); sauver(); },
    // Retour à la situation de départ de la garde : chaque professionnel de la section en garde selon son régime, sans volontaire, renfort, remplacement ni responsable choisi.
    'pres-reinit': () => {
      if (!confirm('Réinitialiser les présences de la garde du ' + dateCourte(etat.date) + ' ?\n\n• tous les professionnels de la section ' + etat.section + ' repassent en garde (24 h ou jour selon leur régime) ;\n• les volontaires et les SPP en renfort sont retirés ;\n• les remplacements sont annulés ;\n• le chef de groupe, l’officier de garde et les CSAT jour et nuit sont vidés.\n\nLes agents retirés disparaissent aussi de la feuille.')) return;
      const g = garde(); g.pres = {}; g.extras = []; g.rempl = {}; g.resp = {}; remplOuvert = null; garde(); nettoyer(); sauver();
    },
    pres: (d, el) => { garde().pres[d.id] = el.value; nettoyer(); sauver(); },
    'extra-ajout': d => { const g = garde(), a = agent(d.id); g.extras.push(a.id); g.pres[a.id] = a.statut === 'SPP' && a.regime === '24H' ? 'Garde 24 h' : 'Garde jour'; sauver(); const i = $('rech-' + a.statut); if (i) i.focus(); },
    'extra-creer': d => { const id = idNeuf('n'); etat.agents.push({ id, o: Math.max(0, ...etat.agents.map(a => a.o || 0)) + 1, nom: d.nom, grade: d.type === 'SPP' ? 'SGT' : 'SAP', statut: d.type, section: null, regime: d.type === 'SPP' ? '24H' : '12H', chef: false, comp: [] }); actions['extra-ajout']({ id }); },
    'extra-suppr': d => { const g = garde(); g.extras = g.extras.filter(x => x !== d.id); delete g.pres[d.id]; nettoyer(); sauver(); },
    'menu-fermer': () => {},
    vsav: (d, el) => { const g = garde(), v = nomsVsav(g); v[+d.i] = el.value.replace(/^\s*VSAV\s*/i, '').trim() || VSAV_DEFAUT[+d.i]; g.vsav = v; etat.vsav = v.slice(); sauver(); },
    retirer: d => { delete garde().aff[per][d.slot]; sauver(); },
    vider: () => { if (confirm('Retirer tous les agents de la feuille de ' + (per === 'J' ? 'jour' : 'nuit') + ' ?')) { garde().aff[per] = {}; sauver(); } },
    copier: () => { recopierJour(); sauver(); },
    libre: (d, el) => { const g = garde(); g.libre[per][d.cell] = el.value; sauver(false); if (d.cell === 'D4') document.querySelectorAll('.centre [data-auto="officier"]').forEach(x => { x.textContent = el.value; }); ajuster(); },
    imprimer: d => {
      const z = $('impression'); z.innerHTML = [...(d.per || 'JN')].map(p => `<div class="page">${feuilleHTML(p, false)}</div>`).join('');
      z.classList.add('mesure'); ajuster(z); z.classList.remove('mesure'); // la zone d'impression est cachée à l'écran : on la mesure hors champ
      window.print();
    },
    enregistrer: () => { const g = garde(); nettoyer(); g.vsav = nomsVsav(g);
      if (!(g.enregistree && g.mq && etat.date < aujourdhui())) { const M = masqueSection(); g.mq = M.id; if (M.id !== 'defaut') (etat.masquesArch = etat.masquesArch || {})[M.id] = M; } // la garde garde son masque
      ecrireJournal(etat.section, etat.date, g); g.enregistree = true; g.le = new Date().toISOString(); versionner(g); sauver(); },
    param: d => ouvrirParam(d.type),
    'ag-fermer': () => dlg().close(),
    'ag-ajout': () => {
      const u = moi(), spp = fenetre === 'SPP'; if (!u) return;
      etat.agents.unshift({ id: idNeuf('n'), o: Math.min(0, ...etat.agents.map(a => a.o || 0)) - 1, nom: '', grade: 'SAP', statut: fenetre, section: spp ? u.section : null, regime: spp ? '24H' : '12H', chef: false, comp: [] });
      filtre = ''; dlg().querySelector('.ag-filtre').value = ''; sauver(false); rendreAgents(); dlg().querySelector('.defile').scrollTop = 0; dlg().querySelector('tbody input.nom').focus();
    },
    'ag-suppr': d => { const a = agent(d.id); if (!gerable(a) || a.chef) return; if (confirm('Supprimer ' + (nomAff(a) || 'cet agent') + ' de la base ?')) { etat.agents = etat.agents.filter(x => x.id !== d.id); delete etat.journal[d.id]; sauver(false); rendreAgents(); } },
    ag: (d, el) => {
      const a = agent(d.id), u = moi(), v = el.value; if (!gerable(a)) return;
      if (d.champ === 'nom') a.nom = v.toUpperCase().trim();
      else if (d.champ === 'section') {
        if (a.statut !== 'SPP') return;
        if (a.chef || u.admin) { if ([1, 2, 3, 4].includes(+v)) a.section = +v; else if (!a.chef) a.section = null; } else a.section = v === '—' ? null : u.section;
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
    // --- éditeur du masque ---
    masque: () => { if (peutMasque()) { mq = { section: etat.section, m: clone(masqueSection()), a: 'A1', b: 'A1', hist: [] }; rendre(); } },
    'mq-type': (d, el) => { if (mq) { poser(mq.a, el.value); const t = $('mq-t'); if (t) t.focus(); } },
    'mq-valeur': (d, el) => { if (!mq) return; const x = mq.m.c[mq.a]; if (x && 'smav'.includes(x.k)) poser(mq.a, x.k, el.value); },
    'mq-fond': (d, el) => { if (!mq) return; const bg = d.bg != null && el.tagName !== 'INPUT' ? d.bg : el.value; modif(M => casesSel().forEach(c => { if (!M.c[c]) { if (bg) M.c[c] = { k: 'e', t: '', bg }; } else if (bg) M.c[c].bg = bg; else delete M.c[c].bg; })); },
    'mq-gras': () => { if (!mq) return; const on = !(mq.m.c[mq.a] || {}).b; modif(M => casesSel().forEach(c => { if (M.c[c]) { if (on) M.c[c].b = 1; else delete M.c[c].b; } })); },
    'mq-taille': (d, el) => { if (!mq) return; const z = +el.value; if (GROSSEURS.some(g => g[0] === z)) modif(M => casesSel().forEach(c => { if (M.c[c]) { if (z === 1) delete M.c[c].z; else M.c[c].z = z; } })); },
    'mq-al': d => { if (mq) modif(M => casesSel().forEach(c => { if (M.c[c]) { if (d.al === 'g' || d.al === 'd') M.c[c].al = d.al; else delete M.c[c].al; } })); },
    'mq-pli': () => { if (!mq) return; const on = !(mq.m.c[mq.a] || {}).pli; modif(M => casesSel().forEach(c => { if (M.c[c]) { if (on) M.c[c].pli = 1; else delete M.c[c].pli; } })); },
    // Fusion : la case en haut à gauche garde son contenu (à défaut, le premier contenu trouvé) ; les autres sont vidées.
    'mq-fusion': () => { if (!mq) return; const R = rectSel(), S = casesSel(); if (S.length < 2) return; const a = COLS[R.c1] + R.r1;
      modif(M => { const reste = M.c[a] || S.map(c => M.c[c]).find(Boolean); S.forEach(c => { delete M.c[c]; delete M.f[c]; }); if (reste) M.c[a] = reste; M.f[a] = [R.c2 - R.c1 + 1, R.r2 - R.r1 + 1]; }); mq.a = mq.b = a; rendre(); },
    'mq-separer': () => { if (mq) { const S = casesSel(); modif(M => S.forEach(c => { delete M.f[c]; })); } },
    'mq-vider': () => { if (mq) { const S = casesSel(); modif(M => S.forEach(c => { delete M.c[c]; })); } },
    'mq-annuler': () => { if (mq && mq.hist.length) { mq.m = JSON.parse(mq.hist.pop()); mq.frappe = false; mq.a = mq.b = ancreDe(mq.m, mq.a); rendre(); } },
    'mq-defaut': () => { if (mq && confirm('Reprendre le masque d’origine ? (« Annuler » permet de revenir en arrière)')) { modif(() => { mq.m = clone(MASQUE_DEFAUT); }); mq.a = mq.b = 'A1'; rendre(); } },
    'mq-copier': (d, el) => { const s = +el.value; if (mq && [1, 2, 3, 4].includes(s) && s !== etat.section) { modif(() => { mq.m = clone(masqueSection(s)); }); mq.a = mq.b = 'A1'; rendre(); } },
    'mq-abandon': () => { if (mq && (!mq.hist.length || confirm('Abandonner les modifications du masque ?'))) { mq = null; rendre(); } },
    'mq-enregistrer': () => {
      if (!mq || !peutMasque()) return; const M = mq.m, abs = piquetsAbsents(M);
      if (abs.length && !confirm(`${abs.length} piquet(s) ne figurent pas sur le masque : ${abs.map(p => p.nom).join(', ')}.\nAucun agent ne pourra y être affecté. Enregistrer quand même ?`)) return;
      etat.masques = etat.masques || {};
      if (canon(M) === canon(MASQUE_DEFAUT)) delete etat.masques[etat.section];
      else if (canon(M) !== canon(masqueSection())) { M.id = idNeuf('m'); etat.masques[etat.section] = M; }
      mq = null; sauver();
    },
    'cdg-liste': () => {
      if (!peutMasque()) return;
      const t = prompt('Chefs de groupe proposés à l’étape Présences, séparés par des virgules.\nLa liste est commune aux quatre sections.', chefsGroupe().join(', '));
      if (t === null) return;
      etat.chefsGroupe = [...new Set(t.split(/[,;\n]/).map(x => x.trim().replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean))].slice(0, 30);
      sauver();
    },
    mdp: () => {
      const ancien = prompt('Mot de passe actuel :'); if (ancien == null) return; const neuf = prompt('Nouveau mot de passe (8 caractères au moins) :'); if (neuf == null) return;
      if (prompt('Nouveau mot de passe, une seconde fois :') !== neuf) return alert('Les deux saisies sont différentes : mot de passe inchangé.');
      api('POST', '/api/motdepasse', { ancien, nouveau: neuf }).then(() => alert('Mot de passe modifié.')).catch(e => alert(e.message));
    },
    'mdp-compte': d => {
      const a = agent(d.id); if (!a || !a.chef) return; const neuf = prompt(`Mot de passe du compte ${nomAff(a)} (8 caractères au moins) — à lui transmettre, il pourra le changer :`); if (neuf == null) return;
      api('POST', '/api/motdepasse', { agent: a.id, nouveau: neuf }).then(() => { if (comptesAvec && !comptesAvec.includes(a.id)) comptesAvec.push(a.id); rendreAgents(); alert('Mot de passe défini pour ' + nomAff(a) + '.'); }).catch(e => alert(e.message));
    },
    choisir: d => { $('l-id').value = d.ident; $('l-mdp').value = ''; $('l-mdp').focus(); },
    demo: d => { $('l-id').value = d.ident; $('l-mdp').value = MDP_DEMO; $('l-mdp').focus(); },
    deconnexion: () => { vue = null; mq = null; erreurLogin = ''; if (SRV) { api('POST', '/api/deconnexion', {}).catch(() => {}); session = null; srv = {}; etat = vide(); rendre(); chargerChefs(); return; } ouvrirSession(null); rendre(); },
    reinit: () => { if (!SRV && confirm('Effacer toutes les données de la maquette (agents, gardes, historique) ?')) { etat = initial(); ouvrirSession(null); erreurLogin = ''; sauver(); } },
  };
  // Clic droit sur un agent de la feuille : petite fenêtre « Retirer l'agent ».
  function fermerMenu() { const m = $('menu'); if (m) m.hidden = true; }
  function ouvrirMenu(x, y, slot) {
    const m = $('menu'), a = agent(garde().aff[per][slot]), s = posteDuSlot(slot); if (!m || !a) return;
    m.innerHTML = `<b>${esc(nomTenu(a))}</b><small>${esc(s && !s.libre ? s.nom : 'case libre')} · feuille de ${per === 'J' ? 'jour' : 'nuit'}</small><button class="pr" data-act="retirer" data-slot="${slot}">Retirer l’agent</button><button data-act="menu-fermer">Annuler</button>`;
    m.hidden = false; m.style.left = Math.min(x, window.innerWidth - 230) + 'px'; m.style.top = Math.min(y, window.innerHeight - 130) + 'px';
  }
  document.addEventListener('contextmenu', e => { const td = e.target.closest && e.target.closest('#atelier td[data-slot]'); if (!td || !garde().aff[per][td.dataset.slot]) return; e.preventDefault(); ouvrirMenu(e.clientX, e.clientY, td.dataset.slot); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') fermerMenu(); });
  // Double-clic sur un agent d'une liste : première case vide du piquet de cette liste.
  document.addEventListener('dblclick', e => {
    const it = e.target.closest && e.target.closest('.it[data-agent]'); if (!it) return;
    const aff = garde().aff[per], poses = piquetsPoses(), s = slotsDe(it.dataset.comp.split(',')).find(x => poses.has(x.id) && !aff[x.id]); if (s) { affecter(per, s.id, it.dataset.agent); sauver(); }
  });
  // Éditeur du masque : clic = sélection (Maj + clic : étendre), flèches, Suppr, Ctrl + Z ; glisser une case sur une autre les échange.
  document.addEventListener('click', e => { const td = mq && e.target.closest('#masque td[data-c]'); if (!td) return; if (e.shiftKey) mq.b = td.dataset.c; else mq.a = mq.b = td.dataset.c; mq.frappe = false; rendre(); });
  document.addEventListener('keydown', e => {
    if (!mq || !$('masque') || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || '')) return;
    const pas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (pas) { const de = e.shiftKey ? mq.b : mq.a, f = mq.m.f[ancreDe(mq.m, de)] || [1, 1], x = colDe(ancreDe(mq.m, de)) + (pas[0] > 0 ? f[0] : pas[0]), y = ligDe(ancreDe(mq.m, de)) + (pas[1] > 0 ? f[1] : pas[1]);
      if (x < 0 || x > 7 || y < 1 || y > NL) return; const c = ancreDe(mq.m, COLS[x] + y); if (e.shiftKey) mq.b = c; else mq.a = mq.b = c; mq.frappe = false; e.preventDefault(); rendre(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); actions['mq-vider'](); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); actions['mq-annuler'](); }
  });
  let porte = null; // { de: case déplacée } ou { pose: champ pris dans la réserve }
  document.addEventListener('dragstart', e => {
    if (!mq || !e.target.closest) return; const td = e.target.closest('#masque td[data-c]'), ch = e.target.closest('[data-pose]'); if (!td && !ch) return;
    porte = td ? { de: td.dataset.c } : { pose: ch.dataset.pose }; e.dataTransfer.setData('text/plain', 'masque'); e.dataTransfer.effectAllowed = 'move';
  });
  document.addEventListener('dragend', () => { porte = null; });
  document.addEventListener('dragover', e => { if (!porte) return; const td = e.target.closest('#masque td[data-c]'); document.querySelectorAll('#masque .survol').forEach(x => x.classList.remove('survol')); if (td && td.dataset.c !== porte.de) { td.classList.add('survol'); e.preventDefault(); } });
  document.addEventListener('drop', e => {
    if (!porte || !mq) return; const td = e.target.closest('#masque td[data-c]'), t = porte; porte = null; if (!td) return; e.preventDefault();
    const b = td.dataset.c, a = t.de;
    if (a) { if (a === b) return; modif(M => { const x = M.c[a], y = M.c[b]; if (y) M.c[a] = y; else delete M.c[a]; if (x) M.c[b] = x; else delete M.c[b]; }); } // échange des contenus ; les fusions restent en place
    else { const i = t.pose.indexOf(':'); poser(b, t.pose.slice(0, i), t.pose.slice(i + 1)); }
    mq.a = mq.b = b; rendre();
  });
  document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!e.target.closest('#menu') || el) fermerMenu(); if (el && actions[el.dataset.act]) actions[el.dataset.act](el.dataset, el); });
  document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el && actions[el.dataset.chg]) actions[el.dataset.chg](el.dataset, el); });
  document.addEventListener('input', e => {
    if (e.target.id !== 'mq-t' || !mq) return; const d = mq.m.c[mq.a]; if (!d || d.k !== 'e') return;
    if (!mq.frappe) { mq.hist.push(JSON.stringify(mq.m)); mq.frappe = true; } // une seule étape d'annulation par libellé saisi
    d.t = e.target.value; const td = document.querySelector(`#masque td[data-c="${mq.a}"]`); if (td) { td.textContent = d.t; ajuster(); }
  });
  document.addEventListener('input', e => { const el = e.target; if (el.dataset.rech) suggestions(el.dataset.rech, el.value); else if (el.classList.contains('ag-filtre')) { filtre = el.value; rendreAgents(); } });
  document.addEventListener('submit', e => {
    if (e.target.id !== 'f-login') return; e.preventDefault();
    if (SRV) { // prototype : le serveur vérifie le mot de passe et ouvre la session
      const ident = $('l-id').value.trim(), mdp = $('l-mdp').value; pret = false; rendre();
      api('POST', '/api/connexion', { ident, mdp }).then(r => { erreurLogin = ''; session = r.agent; return charger(); })
        .catch(err => { pret = true; session = null; erreurLogin = err.message; rendre(); const i = $('l-id'); if (i) { i.value = ident; i.focus(); } });
      return;
    }
    const mat = $('l-id').value.trim(), a = mat && etat.agents.find(x => x.chef && identDe(x) && norm(identDe(x)) === norm(mat));
    if (a && $('l-mdp').value === MDP_DEMO) { erreurLogin = ''; ouvrirSession(a.id); } else erreurLogin = 'Identifiant ou mot de passe incorrect.';
    rendre(); if (!moi()) { $('l-id').value = mat; $('l-id').focus(); }
  });
  // Listes de suggestions : elles se referment dès qu'on quitte le champ (clic ailleurs, tabulation, Échap) et se rouvrent quand on y revient.
  const fermerSugg = sauf => document.querySelectorAll('.sugg').forEach(b => { if (!sauf || !sauf.contains(b)) b.innerHTML = ''; });
  const quitterRech = e => { const r = e.target.closest && e.target.closest('.rech'); fermerSugg(r); if (r && e.type === 'focusin' && e.target.dataset.rech && e.target.value) suggestions(e.target.dataset.rech, e.target.value); };
  document.addEventListener('focusin', quitterRech); document.addEventListener('mousedown', quitterRech);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && e.target.dataset && e.target.dataset.rech) { fermerSugg(); e.target.blur(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.rech) { const b = $('sugg-' + e.target.dataset.rech).querySelector('button'); if (b) b.click(); } });
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', () => { if (moi()) { nettoyer(); sauver(); } }));

  /* ---------- glisser-déposer ---------- */
  let traine = null; // { id, de } : agent déplacé et, s'il vient de la feuille, sa case d'origine
  const fin = () => { traine = null; document.body.classList.remove('glisse'); document.querySelectorAll('.oui,.non,.survol,.cible').forEach(x => x.classList.remove('oui', 'non', 'survol', 'cible')); };
  document.addEventListener('dragstart', e => {
    const el = e.target.closest && e.target.closest('[data-agent]'); if (!el) return;
    traine = { id: el.dataset.agent, de: el.dataset.de || null }; e.dataTransfer.setData('text/plain', traine.id); e.dataTransfer.effectAllowed = traine.de ? 'copyMove' : 'move';
    const a = agent(traine.id);
    document.querySelectorAll('#atelier [data-slot]').forEach(td => { const k = td.dataset.slot; td.classList.add(traine.de || estLibre(k) || peut(aptitudes(a), POSTES[k].comp) ? 'oui' : 'non'); });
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
      const slot = td.dataset.slot;
      if (t.de) g.aff[per][slot] = t.id; // depuis la feuille : le nom est dupliqué (la case d'origine le garde) et remplace l'occupant éventuel
      else affecter(per, slot, t.id);
      if (estLibre(slot)) delete g.libre[per][slot.slice(1)]; // l'agent remplace le texte saisi
      sauver();
    } else if (e.target.closest('[data-zone]') && t.de) { delete g.aff[per][t.de]; sauver(); }
  });

  window.addEventListener('resize', () => ajuster());
  window.addEventListener('storage', e => { if (!SRV && e.key === CLE) { etat = lire() || etat; migrer(); rendre(); } });
  rendre();
  if (SRV) api('GET', '/api/session').then(r => { session = r.agent; if (session) return charger(); pret = true; rendre(); chargerChefs(); }).catch(() => { pret = true; erreurLogin = 'Le serveur ne répond pas.'; rendre(); });
})();
