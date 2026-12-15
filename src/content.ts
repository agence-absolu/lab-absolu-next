const site = 'https://agence-absolu.com';

export const contact = site + '/nous-contacter';
export const allProjects = site + '/projets';
export const legal = site + '/mentions-legales';

export const projects = [
  { id: 'arcs', lead: 'Les', title: 'Arcs', label: 'Les Arcs', description: 'Plateforme & expérience territoriale', image: 'arcs', arrow: 'arcs-1.svg' },
  { id: 'diager', lead: '', title: 'Diager', label: 'Diager', description: 'Plateforme & marque digitale', image: 'diager', arrow: 'diager-3.svg' },
  { id: 'martinique', lead: 'La', title: 'Martinique', label: 'La Martinique', description: 'Valorisation de la destination & expérience digitale', image: 'martinique', arrow: 'martinique-2.svg', url: allProjects + '/martinique-tourisme' },
  { id: 'guerandais', lead: 'Le', title: 'Guérandais', label: 'Le Guérandais', description: 'Plateforme & expérience territoriale', image: 'guerandais', arrow: 'guerandais-2.svg', url: allProjects + '/le-guerandais' },
];

export const expertise = [
  { id: 'strategie', icon: 'strategy', name: 'Stratégie digitale', description: 'Vision, positionnement, parcours et performance.' },
  { id: 'contenus', icon: 'content', name: 'Contenus & activation', description: 'Identité verbale, éditorial, campagnes et social media.' },
  { id: 'design', icon: 'design', name: 'Design & expériences', description: 'Direction artistique, UX/UI, motion et interface.' },
  { id: 'developpement', icon: 'dev', name: 'Développement & plateformes', description: 'Sites, e-commerce, applications et écosystèmes sur mesure.' },
  { id: 'acquisition', icon: 'seo', name: 'Acquisition & performance', description: 'SEO, CRO, campagnes et pilotage des résultats.' },
  { id: 'innovation', icon: 'ia', name: 'Innovation & IA', description: 'Nouveaux usages, prototypes et expériences émergentes.' },
];
