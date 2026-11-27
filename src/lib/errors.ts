const MESSAGES: Record<string, string> = {
  CODE_INVALIDE: 'Code inconnu. Vérifie-le auprès de ton responsable.',
  INTERDIT: "Ton code ne permet pas cette action.",
  JOUEUR_AVEC_HISTORIQUE:
    'Ce joueur a des amendes ou des paiements : retire-le de l’effectif au lieu de le supprimer.',
  INVALIDE: 'Données invalides.',
  HORS_LIGNE: 'Pas de connexion. Réessaie quand tu auras du réseau.',
  SERVEUR: 'Le serveur a rencontré un problème. Réessaie dans un instant.',
};

export class AppError extends Error {
  constructor(public code: keyof typeof MESSAGES) {
    super(MESSAGES[code]);
  }
}

export function errorFromServer(message: string): AppError {
  const known = Object.keys(MESSAGES).find((k) => message.includes(k));
  return new AppError(known ?? 'SERVEUR');
}
