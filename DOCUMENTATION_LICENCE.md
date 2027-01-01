# Gestion Boutique — Guide personnel (Licence, Ubuntu & Windows `.exe`)

Ce document récapitule tout ce qu’il faut savoir pour vendre, installer, mettre à jour et activer **Gestion Boutique** hors ligne.

---

## 1. Principe de la période d’essai et de l’activation

- **Essai gratuit** : **15 jours** à partir du premier lancement de l’application sur l’ordinateur du client.
- Pendant l’essai, un bandeau discret en haut indique le nombre de jours restants avec un bouton **Activer la licence**.
- Au bout de 15 jours, l’application se verrouille sur un écran d’activation propre. **Aucune donnée client n’est perdue** (le client peut même exporter une sauvegarde JSON depuis cet écran).
- **Licence à vie** : une fois activée, l’application est débloquée définitivement sur **cet ordinateur uniquement**. Elle ne peut pas être copiée sur un autre PC.
- **100 % hors ligne** : aucune connexion Internet ni aucun serveur n’est nécessaire, ni pour le client ni pour vous.
- **Double clé (Ed25519)** :
  - L’application `.exe` ne contient que la **clé publique** (elle peut uniquement *vérifier* une clé, jamais en fabriquer).
  - Votre script privé `generer_licence.py` sur Ubuntu contient la **clé privée** (lui seul peut *fabriquer* des clés valides).

---

## 2. Générer une clé d’activation sous Ubuntu

### Installation initiale (une seule fois)

1. Créez un dossier privé **en dehors** du dépôt GitHub, par exemple :
   ```bash
   mkdir -p ~/outils-prives-boutique
   ```
2. Enregistrez votre script **`generer_licence.py`** (contenant votre clé privée Ed25519) à l’intérieur :
   ```
   ~/outils-prives-boutique/generer_licence.py
   ```
3. Vérifiez qu’`openssl` est présent sur Ubuntu (normalement déjà installé) :
   ```bash
   openssl version
   ```
   Si besoin :
   ```bash
   sudo apt update && sudo apt install openssl
   ```
4. Protégez le fichier pour que seul votre compte Ubuntu puisse le lire :
   ```bash
   chmod 700 ~/outils-prives-boutique/generer_licence.py
   ```
5. **Faites une copie de sauvegarde privée** de `generer_licence.py` (clé USB chiffrée ou gestionnaire de mots de passe) : sans ce fichier, vous ne pourrez plus générer de nouvelles clés pour cette version du `.exe`.

> **Important :** Ne déposez **jamais** `generer_licence.py` (ni votre clé privée) sur GitHub ou dans le dossier du projet.

---

### Générer une clé pour un client

1. Demandez au client son **Code Appareil** affiché dans :
   - l’écran d’activation (essai expiré), ou
   - le bouton **Activer la licence** du bandeau d’essai, ou
   - **Paramètres → Licence & activation**.
   Il ressemble à : **`GB-A1B2-C3D4-E5F6`**.

2. Sur votre PC Ubuntu, ouvrez un terminal et lancez :
   ```bash
   python3 ~/outils-prives-boutique/generer_licence.py
   ```
   *(Ou en une seule ligne en passant directement le code :)*
   ```bash
   python3 ~/outils-prives-boutique/generer_licence.py GB-A1B2-C3D4-E5F6
   ```

3. Le script affiche une clé qui commence par **`GB1-...`**.
4. Copiez la clé complète et envoyez-la au client (WhatsApp, SMS, e-mail).
5. Le client la colle dans le champ **Clé d’activation à vie** et clique sur **Activer la licence**. Les retours à la ligne ajoutés par WhatsApp sont ignorés automatiquement.

---

## 3. Reconstruire l’installateur Windows (`.exe`)

À chaque modification du code :

1. Envoyez les fichiers mis à jour sur GitHub (`main`).
2. Sur GitHub, ouvrez **Actions → Build Windows EXE**.
3. Cliquez sur **Run workflow** (branche `main`).
4. Attendez environ 2 minutes jusqu’à **Status : Success** (coche verte).
   - *Note :* l’avertissement jaune `Node.js 20 is deprecated` est un message d’entretien interne de GitHub qui n’empêche pas le `.exe` de fonctionner.
5. En bas de la page, téléchargez le fichier dans **Artifacts** (`.zip`), décompressez-le et récupérez **`Gestion-Boutique-Setup-1.0.0.exe`**.

---

## 4. Où sont stockées les données sur le PC Windows du client

| Élément | Emplacement Windows |
| --- | --- |
| Logiciel installé | `C:\Programmes\Gestion Boutique\` |
| Données boutique (articles, ventes, clients…) | `C:\Utilisateurs\<Utilisateur>\AppData\Roaming\gestion-boutique\Local Storage\leveldb\` |
| État de l’essai & licence activée | `C:\Utilisateurs\<Utilisateur>\AppData\Roaming\gestion-boutique\license-state.json` |
| Dossier téléchargé/décompressé (`.zip`) | Peut être supprimé une fois l’installation terminée |

- Les données et la licence sont **conservées** après un redémarrage du PC ou une mise à jour du `.exe`.
- La licence est **séparée** de la sauvegarde JSON : restaurer une sauvegarde JSON d’un client ne réinitialise pas l’essai et ne transfère pas la licence sur un autre PC.
- Conseillez à chaque client d’exporter régulièrement une sauvegarde depuis **Paramètres → Sauvegarder (JSON)** sur une clé USB ou un disque externe (protection en cas de panne ou formatage du disque).

---

## 5. Aide-mémoire rapide

- Format du Code Appareil : `GB-XXXX-XXXX-XXXX`
- Format de la clé d’activation : `GB1-XXXXX-XXXXX-...`
- Durée d’essai : `15 jours`
- Type de licence : `À vie` (liée au PC du client)
- Détection anti-recul d’horloge : si l’heure du PC recule de plus de 6 heures par rapport à la dernière utilisation, l’app conserve la date la plus récente et affiche un avertissement.
