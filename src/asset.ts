// Préfixe un chemin du site par la base de publication.
// Le site peut être servi depuis un sous-répertoire (lab.agence-absolu.com/absolu-next/) :
// un chemin écrit depuis la racine (« /media/… ») doit passer par asset().
const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');

export const asset = (path: string) => base + path.replace(/^\//, '');
