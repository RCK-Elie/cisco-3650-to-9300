# Cisco 3650 vers 9300

Cette extension VS Code convertit les références d’interfaces d’un Cisco 3650 vers un Catalyst 9300 48 ports. Elle détecte automatiquement un switch unique de 48 ports ou un stack de deux switches de 24 ports.

## Conversion par défaut

| Source Cisco 3650 | Cible Catalyst 9300 |
|---|---|
| `GigabitEthernet1/0/1` à `1/0/24` | `TwoGigabitEthernet1/0/1` à `1/0/24` |
| `GigabitEthernet2/0/1` à `2/0/12` | `TwoGigabitEthernet1/0/25` à `1/0/36` |
| `GigabitEthernet2/0/13` à `2/0/24` | `TenGigabitEthernet1/0/37` à `1/0/48` |

Pour un 3650 unique de 48 ports, le numéro de port est conservé : les ports 1–36 deviennent `TwoGigabitEthernet`, puis les ports 37–48 deviennent `TenGigabitEthernet`.

Les formes complètes et abrégées (`GigabitEthernet` et `Gi`) sont reconnues. Les sous-interfaces sont conservées. Les Port-channels, VLAN, Loopback et autres types d’interfaces ne sont pas modifiés.

## Utilisation

1. Ouvrir ou coller la configuration dans VS Code.
2. Sélectionner la partie à convertir, puis faire un clic droit.
3. Choisir **Cisco : convertir la sélection 3650 vers 9300** ou la commande de nettoyage.

La palette de commandes (`Ctrl+Shift+P`) permet aussi de convertir la sélection ou tout le fichier.

### Ports restants sur une cible 48 ports

Lors de la commande **Cisco : convertir tout le fichier 3650 vers 9300**, si le dernier port configuré est inférieur à 48, l’extension ajoute automatiquement des `interface range` en `shutdown` pour les ports restants. Cette fonction ne s’applique jamais à une simple sélection.

Par exemple, si le dernier port configuré est le port 24 :

```text
interface range TwoGigabitEthernet1/0/25 - 36
 shutdown
exit

interface range TenGigabitEthernet1/0/37 - 48
 shutdown
exit
```

### Nettoyage des blocs d’interfaces

La commande **Cisco : nettoyer les blocs d’interfaces (! → exit)** agit uniquement sur la sélection. Elle :

- remplace uniquement le `!` non indenté qui termine un bloc d’interface sélectionné par `exit` ;
- ajoute une ligne vide avant l’interface suivante ;
- conserve les séparateurs avant le premier bloc, les séparateurs des autres sections et les `!` indentés.

Sélectionner les blocs depuis le début de la première ligne, en incluant leurs séparateurs de fin.

Exemple :

```text
interface GigabitEthernet1/0/1
 description Bureau
exit

interface GigabitEthernet1/0/2
 description Imprimante
exit
```

## Réglages

Dans les paramètres VS Code, chercher **Cisco 3650 vers 9300** pour modifier :

- le numéro du membre cible ;
- le mode source automatique, switch 48 ports ou stack 2 × 24 ports ;
- le nombre de ports par ancien membre ;
- le dernier port `TwoGigabitEthernet` ;
- le nombre maximal de ports cibles.
- l’ajout automatique en `shutdown` des ports restants sur une cible 48 ports.

## Installation manuelle

Dans VS Code : **Extensions** → menu `…` → **Installer à partir d’un fichier VSIX…**, puis sélectionner `cisco-3650-to-9300-1.2.0.vsix`.
