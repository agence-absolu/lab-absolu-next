// Hauteur du bloc avec l'accordéon le plus long ouvert. Un seul l'est à la fois
// (attribut name des <details>) : réservée d'avance, elle évite que le bloc
// change de taille et se recentre quand on passe de l'un à l'autre.
export function tallestAccordion(panel, rows) {
  const opened = rows.find(row => row.open);
  let tallest = 0;
  for (const row of rows) {
    row.open = true;
    tallest = Math.max(tallest, Math.ceil(panel.getBoundingClientRect().height));
  }
  if (opened) opened.open = true;
  else for (const row of rows) row.open = false;
  return tallest;
}
