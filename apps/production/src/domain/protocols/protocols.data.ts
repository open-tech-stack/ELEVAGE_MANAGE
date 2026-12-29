import type { ProtocolTemplate } from './protocol.types';

/** Protocoles de référence par espèce (version 1). Contenu éditorial : la validation par Open Numeric viendra du service content. */
export const PROTOCOLS: ProtocolTemplate[] = [
 {
  "code": "broiler",
  "name": "Poulets de chair",
  "family": "Aviculture",
  "unit": "sujets",
  "tracking": "Par bande (lot)",
  "cycleDays": 45,
  "targetWeightG": 2000,
  "version": 1,
  "validatedBy": null,
  "defaults": {
   "initialCount": 500,
   "priceYoung": 500,
   "priceFeed": 400,
   "salePrice": 3000,
   "mortalityPct": 5,
   "building": "Poulailler 1"
  },
  "curve": [
   {
    "day": 1,
    "weightG": 42
   },
   {
    "day": 7,
    "weightG": 170
   },
   {
    "day": 15,
    "weightG": 430
   },
   {
    "day": 22,
    "weightG": 900
   },
   {
    "day": 29,
    "weightG": 1300
   },
   {
    "day": 36,
    "weightG": 1650
   },
   {
    "day": 45,
    "weightG": 2000
   }
  ],
  "feeding": [
   {
    "fromDay": 1,
    "label": "Démarrage",
    "detail": "Environ 23 % de protéines, distribué 2 fois par jour, eau en continu."
   },
   {
    "fromDay": 15,
    "label": "Croissance",
    "detail": "Environ 20 % de protéines ; augmenter la ration selon la consommation."
   },
   {
    "fromDay": 29,
    "label": "Finition",
    "detail": "Environ 18,5 % de protéines jusqu’à la vente."
   }
  ],
  "schedule": [
   {
    "key": "clean",
    "day": -7,
    "time": "08:00",
    "title": "Nettoyer et désinfecter le poulailler",
    "description": "Retirer l’ancienne litière, laver, désinfecter, laisser sécher.",
    "category": "cleaning",
    "proof": true,
    "guideId": "g-prep"
   },
   {
    "key": "litter",
    "day": -1,
    "time": "16:00",
    "title": "Poser la litière et tester le chauffage",
    "description": "Litière sèche, éleveuse allumée pour contrôle.",
    "category": "control",
    "proof": true,
    "guideId": "g-prep"
   },
   {
    "key": "arrival",
    "day": 1,
    "time": "06:00",
    "title": "Accueillir les poussins",
    "description": "Chauffer à 32-33 °C, donner l’eau puis l’aliment, compter les sujets.",
    "category": "control",
    "critical": true,
    "proof": true,
    "guideId": "g-arrival"
   },
   {
    "key": "vac1",
    "day": 1,
    "time": "09:00",
    "title": "Vaccination J1 (avec le vétérinaire)",
    "description": "Suivre le protocole et les doses de l’ordonnance.",
    "category": "health",
    "critical": true,
    "proof": true,
    "guideId": "g-health"
   },
   {
    "key": "feed-am",
    "day": 1,
    "time": "06:30",
    "title": "Distribuer l’aliment du matin",
    "description": "Vérifier que les mangeoires sont propres, peser la ration.",
    "category": "feeding",
    "everyDays": 1,
    "untilDay": 45,
    "proof": true,
    "guideId": "g-feed"
   },
   {
    "key": "water",
    "day": 1,
    "time": "07:00",
    "title": "Nettoyer les abreuvoirs et mettre l’eau",
    "description": "Vider, brosser, rincer, remplir d’eau propre.",
    "category": "water",
    "everyDays": 1,
    "untilDay": 45,
    "guideId": "g-water"
   },
   {
    "key": "observe",
    "day": 1,
    "time": "12:00",
    "title": "Observer les sujets et compter les morts",
    "description": "Regarder le comportement, la respiration, les fientes.",
    "category": "control",
    "everyDays": 1,
    "untilDay": 45,
    "guideId": "g-sick"
   },
   {
    "key": "feed-pm",
    "day": 1,
    "time": "16:30",
    "title": "Distribuer l’aliment du soir",
    "description": "Peser la ration du soir.",
    "category": "feeding",
    "everyDays": 1,
    "untilDay": 45,
    "proof": true,
    "guideId": "g-feed"
   },
   {
    "key": "weigh",
    "day": 1,
    "time": "08:00",
    "title": "Peser un échantillon de 20 sujets",
    "description": "Prendre 20 sujets au hasard, noter le poids total.",
    "category": "weighing",
    "everyDays": 7,
    "untilDay": 43,
    "proof": true,
    "guideId": "g-weigh"
   },
   {
    "key": "vac2",
    "day": 18,
    "time": "06:30",
    "title": "Rappel vaccinal (avec le vétérinaire)",
    "description": "Selon le protocole prescrit.",
    "category": "health",
    "critical": true,
    "proof": true,
    "guideId": "g-health"
   },
   {
    "key": "vet",
    "day": 29,
    "time": "10:00",
    "title": "Visite de contrôle du vétérinaire",
    "description": "Contrôle général et délais avant vente.",
    "category": "health",
    "guideId": "g-health"
   },
   {
    "key": "buyers",
    "day": 40,
    "time": "09:00",
    "title": "Contacter les acheteurs",
    "description": "Confirmer les quantités et la date d’enlèvement.",
    "category": "sale"
   },
   {
    "key": "sale",
    "day": 45,
    "time": "05:00",
    "title": "Pesée de sortie et vente",
    "description": "Peser, compter, noter chaque vente.",
    "category": "sale",
    "critical": true,
    "proof": true
   }
  ],
  "equipment": [
   {
    "icon": "feeder",
    "name": "Mangeoires",
    "use": "Distribuer l’aliment sans gaspillage",
    "qty": "12",
    "price": 2500
   },
   {
    "icon": "drinker",
    "name": "Abreuvoirs",
    "use": "Eau propre en continu",
    "qty": "10",
    "price": 2000
   },
   {
    "icon": "heater",
    "name": "Éleveuse",
    "use": "Chauffer les poussins",
    "qty": "1",
    "price": 35000
   },
   {
    "icon": "thermo",
    "name": "Thermomètres",
    "use": "Contrôler la température",
    "qty": "2",
    "price": 2500
   },
   {
    "icon": "scale",
    "name": "Balance",
    "use": "Pesée hebdomadaire",
    "qty": "1",
    "price": 15000
   },
   {
    "icon": "spray",
    "name": "Pulvérisateur",
    "use": "Désinfection",
    "qty": "1",
    "price": 12000
   }
  ],
  "zones": [
   {
    "name": "Entrée",
    "detail": "Pédiluve",
    "tone": "alert",
    "span": 1
   },
   {
    "name": "Salle d’élevage",
    "detail": "55 à 65 m² · 8 à 10 sujets/m²",
    "tone": "main",
    "span": 2
   },
   {
    "name": "Eau",
    "detail": "Réserve d’un jour",
    "tone": "water",
    "span": 1
   },
   {
    "name": "Magasin",
    "detail": "Aliment au sec",
    "tone": "store",
    "span": 2
   },
   {
    "name": "Fumier",
    "detail": "À l’écart",
    "tone": "store",
    "span": 1
   }
  ],
  "rules": [
   "Une seule bande d’âge par salle.",
   "Vide sanitaire entre deux bandes.",
   "Litière sèche et bonne aération.",
   "Aucun traitement sans avis vétérinaire."
  ],
  "species": "BROILER"
 },
 {
  "code": "catfish",
  "name": "Silures (Clarias)",
  "family": "Pisciculture",
  "unit": "poissons",
  "tracking": "Par bassin, effectif estimé",
  "cycleDays": 168,
  "targetWeightG": 300,
  "version": 1,
  "validatedBy": null,
  "defaults": {
   "initialCount": 2000,
   "priceYoung": 50,
   "priceFeed": 600,
   "salePrice": 1800,
   "mortalityPct": 30,
   "building": "Bassin 2"
  },
  "curve": [
   {
    "day": 1,
    "weightG": 3
   },
   {
    "day": 28,
    "weightG": 15
   },
   {
    "day": 56,
    "weightG": 45
   },
   {
    "day": 84,
    "weightG": 95
   },
   {
    "day": 112,
    "weightG": 160
   },
   {
    "day": 140,
    "weightG": 230
   },
   {
    "day": 168,
    "weightG": 300
   }
  ],
  "feeding": [
   {
    "fromDay": 1,
    "label": "Alevinage",
    "detail": "Aliment riche (30 à 40 % de protéines), environ 8 % de la biomasse en 2 repas."
   },
   {
    "fromDay": 57,
    "label": "Pré-grossissement",
    "detail": "Environ 4 % de la biomasse ; réduire si l’eau est très verte."
   },
   {
    "fromDay": 113,
    "label": "Grossissement",
    "detail": "Environ 2 à 3 % de la biomasse jusqu’à la récolte."
   }
  ],
  "schedule": [
   {
    "key": "prep",
    "day": -14,
    "time": "08:00",
    "title": "Vider, sécher et préparer le bassin",
    "description": "Réparer les digues, poser la grille, remettre en eau.",
    "category": "cleaning",
    "proof": true,
    "guideId": "g-pond"
   },
   {
    "key": "stock",
    "day": 1,
    "time": "07:00",
    "title": "Mettre les alevins en charge",
    "description": "Vérifier l’eau, acclimater 20 minutes, compter.",
    "category": "control",
    "critical": true,
    "proof": true,
    "guideId": "g-pond"
   },
   {
    "key": "water",
    "day": 1,
    "time": "07:30",
    "title": "Relever l’eau (température, pH, oxygène)",
    "description": "Mesurer au même endroit, noter la couleur.",
    "category": "water",
    "everyDays": 1,
    "untilDay": 168,
    "proof": true,
    "guideId": "g-waterq"
   },
   {
    "key": "feed-am",
    "day": 1,
    "time": "08:00",
    "title": "Nourrir les silures (matin)",
    "description": "Au même endroit, observer l’appétit.",
    "category": "feeding",
    "everyDays": 1,
    "untilDay": 168,
    "proof": true,
    "guideId": "g-fishfeed"
   },
   {
    "key": "feed-pm",
    "day": 1,
    "time": "17:00",
    "title": "Nourrir les silures (soir)",
    "description": "Arrêter si les poissons ne montent plus.",
    "category": "feeding",
    "everyDays": 1,
    "untilDay": 168,
    "guideId": "g-fishfeed"
   },
   {
    "key": "dike",
    "day": 1,
    "time": "10:00",
    "title": "Contrôler digues, grilles et fuites",
    "description": "Faire le tour du bassin.",
    "category": "control",
    "everyDays": 7,
    "untilDay": 168,
    "guideId": "g-pond"
   },
   {
    "key": "sample",
    "day": 14,
    "time": "07:00",
    "title": "Pêche de contrôle",
    "description": "Peser un échantillon, trier, recalculer la ration.",
    "category": "weighing",
    "everyDays": 14,
    "untilDay": 168,
    "proof": true,
    "guideId": "g-sample"
   },
   {
    "key": "harvest",
    "day": 168,
    "time": "06:00",
    "title": "Récolte et vente",
    "description": "Vidanger progressivement, peser, noter les ventes.",
    "category": "sale",
    "critical": true,
    "proof": true,
    "guideId": "g-pond"
   }
  ],
  "equipment": [
   {
    "icon": "pond",
    "name": "Bassin 200 m²",
    "use": "Grossissement",
    "qty": "1",
    "price": 180000
   },
   {
    "icon": "net",
    "name": "Épuisette",
    "use": "Pêche de contrôle",
    "qty": "2",
    "price": 6000
   },
   {
    "icon": "kit",
    "name": "Kit d’analyse",
    "use": "pH et oxygène",
    "qty": "1",
    "price": 25000
   },
   {
    "icon": "thermo",
    "name": "Thermomètre",
    "use": "Température de l’eau",
    "qty": "1",
    "price": 2500
   },
   {
    "icon": "scale",
    "name": "Balance",
    "use": "Poids de l’échantillon",
    "qty": "1",
    "price": 15000
   },
   {
    "icon": "aerator",
    "name": "Aérateur (option)",
    "use": "Oxygéner l’eau",
    "qty": "1",
    "price": 90000
   }
  ],
  "zones": [
   {
    "name": "Arrivée d’eau",
    "detail": "Filtre et grille",
    "tone": "water",
    "span": 1
   },
   {
    "name": "Bassin de grossissement",
    "detail": "200 m² · 80 à 100 cm",
    "tone": "main",
    "span": 2
   },
   {
    "name": "Vidange",
    "detail": "Vers bas-fond",
    "tone": "alert",
    "span": 1
   },
   {
    "name": "Magasin",
    "detail": "Aliment et balance",
    "tone": "store",
    "span": 2
   },
   {
    "name": "Alevinage",
    "detail": "Bassin d’acclimatation",
    "tone": "water",
    "span": 1
   }
  ],
  "rules": [
   "Eau disponible toute la saison.",
   "Densité de l’ordre de 10 alevins/m² en monoculture.",
   "Deux repas par jour au même endroit.",
   "Arrêter de nourrir si les poissons sont en détresse."
  ],
  "water": {
   "tempMin": 20,
   "tempMax": 30,
   "phMin": 6.5,
   "phMax": 8,
   "o2Min": 3
  },
  "species": "CATFISH"
 }
];
