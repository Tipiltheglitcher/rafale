// Relais TURN utilisé par défaut par TOUS les joueurs (hôte et invités), sans rien régler dans le jeu.
//
// Pourquoi : sur beaucoup de réseaux (4G, certaines box, réseaux d'école ou d'entreprise), deux navigateurs
// ne peuvent pas se connecter directement. Sans relais, l'invité reste bloqué sur « Connexion… » puis voit
// « Le salon ne répond pas ». Le relais fait passer le trafic par un serveur intermédiaire quand le direct échoue.
//
// Comment le remplir (gratuit, 20 Go/mois) :
//   1. Créer un compte sur https://dashboard.metered.ca/signup
//   2. Menu « TURN Server » → « Add Credential » → « Show ICE Servers Array »
//   3. Copier le nom d'utilisateur et le mot de passe affichés dans `user` et `pass` ci-dessous.
//
// Ces identifiants finissent forcément dans le code du site (c'est le cas de tout jeu WebRTC) : ils ne
// donnent accès qu'au relais, et on peut les supprimer/recréer à tout moment dans le tableau de bord.
//
// Si un joueur renseigne son propre serveur dans Paramètres → Réseau, c'est le sien qui est utilisé.
export const DEFAULT_TURN = {
  urls: [
    'turn:eu-west.relay.metered.ca:80',
    'turn:eu-west.relay.metered.ca:80?transport=tcp',
    'turn:eu-west.relay.metered.ca:443',
    'turns:eu-west.relay.metered.ca:443?transport=tcp',
  ],
  user: 'fe27b201984fa6f33d23440a',
  pass: 'dRz5EJyC4J79kbkd',
};
