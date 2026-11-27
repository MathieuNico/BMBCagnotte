# 🏀 BMB Cagnotte

Application mobile (PWA) pour gérer les amendes des équipes séniors : joueurs, barème, amendes et statistiques.

## Ce qu'elle fait

- **Club** : la cagnotte totale et celle de chaque équipe.
- **Amendes** : un motif, un ou plusieurs joueurs, et c'est ajouté. Historique par mois.
- **Joueurs** : le total et l'historique de chacun.
- **Barème** : les motifs et leur prix, propres à chaque équipe.
- **Stats** : évolution de la cagnotte, mois par mois, répartition par motif, classement des joueurs, comparaison des équipes, objectif week-end et récap à partager.

La cagnotte correspond au **total des amendes données**. Le suivi des paiements et la caisse ne sont pas gérés pour le moment.

## Qui peut faire quoi

On se connecte avec un code, sans créer de compte.

| Code | Pour qui | Droits |
|---|---|---|
| Administrateur | Toi | Tout : créer les équipes, voir et changer les codes |
| Trésorier (un par équipe) | Responsable de la cagnotte | Voir tout le club, modifier son équipe |
| Club | Tous les joueurs | Consultation de toutes les équipes |

Toute personne qui a un code a les droits de ce code. S'il circule trop, change-le dans **Codes d'accès**.

## Le parcours d'un joueur

1. Il saisit le **code du club**.
2. Il choisit son **équipe**.
3. Il choisit son **prénom** dans l'effectif saisi par le trésorier, puis confirme.
4. Il arrive sur la cagnotte de son équipe.

Le téléphone s'en souvient : à la réouverture, il arrive directement sur son équipe. Il devra recommencer seulement s'il se déconnecte, efface les données de son navigateur ou utilise un autre appareil. Si le code du club change, on lui redemande le code, mais pas son prénom. S'il est retiré de l'effectif, on lui redemande son équipe et son prénom.

Le prénom choisi sert à personnaliser l'affichage : ce n'est pas un compte protégé par mot de passe. Il ne donne aucun droit de modification.

## Essayer sur ton ordinateur

Il faut [Node.js](https://nodejs.org) 22 ou plus récent.

```powershell
npm install
```

```powershell
npm run dev
```

Ouvre ensuite l'adresse affichée (en général http://localhost:5173). Sans configuration, l'application est en **mode démo** : des données fictives, enregistrées uniquement sur l'appareil.

## Mise en ligne

Pour que tout le monde voie les mêmes montants, il faut une base partagée (Supabase) et un hébergement. Les deux ont une offre gratuite.

### 1. La base de données (Supabase)

1. Crée un compte et un projet sur [supabase.com](https://supabase.com) (région en Europe).
2. Dans **SQL Editor**, ouvre une nouvelle requête, colle tout le contenu de [supabase/schema.sql](supabase/schema.sql), puis clique sur **Run**.
3. Le résultat affiche ton **code administrateur** et le **code club** : note-les.
   Pour les revoir : `select * from bmb_club;`
4. Dans les réglages du projet (**API / API Keys**), relève l'**URL du projet** et la clé **publishable** (ou **anon**).
   N'utilise jamais la clé **secret** / **service_role** dans l'application.

À savoir : sur l'offre gratuite, Supabase met en pause un projet resté longtemps inactif (par exemple pendant l'été). On le réactive depuis le tableau de bord.

### 2. L'hébergement (Netlify)

1. Crée un compte sur [netlify.com](https://www.netlify.com) avec ton compte GitHub.
2. **Add new project** → **Import an existing project** → GitHub → ce dépôt. La commande de construction est déjà réglée par `netlify.toml`.
3. Avant de déployer, ajoute les deux variables d'environnement :

| Nom | Valeur |
|---|---|
| `VITE_SUPABASE_URL` | l'URL du projet, du type `https://xxxxx.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | la clé publishable (ou anon) |

4. Déploie. Netlify te donne l'adresse du site, que tu peux renommer dans les réglages.

Ensuite, chaque envoi sur la branche `main` met le site à jour. Si le site affiche « Démo », les variables manquent : ajoute-les puis relance un déploiement.

Pour utiliser la base partagée sur ton ordinateur, copie `.env.example` en `.env.local` et remplis les mêmes valeurs.

### 3. Premier lancement

1. Connecte-toi avec le code administrateur.
2. Crée les équipes (un barème de départ est ajouté, modifiable).
3. Dans chaque équipe, ajoute les joueurs.
4. Dans **Codes d'accès**, envoie à chaque trésorier son code.
5. Une fois les effectifs saisis, envoie aux joueurs l'adresse du site et le code club.

### 4. Installer sur les téléphones

À faire **avant** de saisir le code :

- **iPhone** : ouvrir le lien dans Safari → Partager → « Sur l'écran d'accueil », puis ouvrir l'application depuis son icône.
- **Android** : ouvrir le lien dans Chrome → menu ⋮ → « Installer l'application ».

Sur iPhone, l'application installée et Safari ne partagent pas la connexion, et Safari peut effacer celle d'un site non visité pendant quelques jours. L'installation évite ces deux désagréments.

## Hors ligne

L'application s'ouvre sans réseau et affiche les dernières données reçues. Les saisies demandent une connexion.

## Développement

```powershell
npm test
```

Les tests couvrent les calculs, le mode démo et les droits d'accès du fichier SQL (exécuté dans un PostgreSQL embarqué).

```powershell
npm run icons
```

Régénère les icônes de `public/`.
