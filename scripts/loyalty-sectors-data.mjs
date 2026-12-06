// Copy for the loyalty-card sector pages. Product facts used here: 5/8/10/12/15 visits, four reward types,
// one visit per customer per day, permanent QR code, no app, first name + e-mail to join.
// math: [average spend, visits, cost of the reward to the business] — always shown as an example.
export const sectors = [
  {
    id: "restaurant", photo: "restaurant",
    fr: {
      slug: "restaurant", source: "restaurants", name: "Restaurants", anchor: "Carte de fidélité pour restaurant",
      title: "Carte de fidélité restaurant : digitale et gratuite | SB Marketing",
      description: "Créez une carte de fidélité digitale pour votre restaurant. Vos clients scannent un QR code à table, sans application. Idées de récompenses et exemple de coût.",
      h1: "La carte de fidélité digitale pour votre restaurant",
      intro: "Un client satisfait ne revient pas toujours : il oublie, ou il essaie l’adresse d’à côté. Un QR code sur la table lui donne une raison de revenir chez vous.",
      alt: "Salle de restaurant avec des tables dressées",
      whyTitle: "Pourquoi une carte de fidélité fonctionne en restauration",
      why: ["Le service du midi vit des habitués : bureaux, commerces et artisans du quartier. Ils déjeunent dehors plusieurs fois par semaine et choisissent souvent entre trois ou quatre adresses. Une récompense visible sur leur téléphone peut faire pencher la balance.", "Le soir, les visites sont plus espacées. Un programme court, en 5 visites, reste atteignable pour un couple ou une famille qui vient une fois par mois."],
      rewards: [[10, "Un plat du jour offert", "Pour la clientèle du midi, qui vient souvent et connaît votre formule."], [5, "Un dessert ou un café gourmand offert", "Pour le soir : peu coûteux pour vous, agréable à recevoir en fin de repas."], [8, "10 % sur l’addition suivante", "Pour une carte variée, quand vous ne voulez pas imposer un plat précis."]],
      math: [16, 10, 5], mathText: "un déjeuner à 16 € et un plat du jour qui vous coûte 5 € en matières premières",
      placesTitle: "Où placer le QR code dans un restaurant",
      places: [["Sur les tables", "Un petit chevalet est lu pendant l’attente des plats, quand le client a son téléphone en main."], ["Avec l’addition", "C’est le moment où l’équipe peut dire une phrase simple : « Vous avez notre carte de fidélité ? »"], ["Sur les sacs à emporter", "Le client qui commande à emporter découvre le programme chez lui et s’inscrit au calme."]],
      faq: [["Une table de quatre personnes compte-t-elle pour quatre visites ?", "Chaque personne a sa propre carte. Si les quatre convives s’inscrivent, chacun cumule sa visite. Une même carte ne peut compter qu’une visite par jour."], ["Peut-on réserver la récompense au service du midi ?", "Oui. Vous rédigez les conditions affichées sur la carte, par exemple « valable du lundi au vendredi, au déjeuner »."], ["La carte convient-elle à la vente à emporter ?", "Oui. Le programme compte des visites, pas des tables. Un retrait au comptoir peut donc être récompensé comme un repas sur place."], ["Faut-il un logiciel de caisse particulier ?", "Non. La carte s’ouvre dans le navigateur du téléphone et vous suivez le programme dans un tableau de bord en ligne."]]
    },
    en: {
      slug: "restaurants", source: "restaurants", name: "Restaurants", anchor: "Loyalty card for restaurants",
      title: "Restaurant Loyalty Card: Free & Digital | SB Marketing",
      description: "Create a digital loyalty card for your restaurant. Guests scan a QR code at the table, with no app to download. See reward ideas and a worked cost example.",
      h1: "The digital loyalty card for your restaurant",
      intro: "Happy guests don’t always come back: they forget, or they try the place next door. A QR code on the table gives them a reason to choose you again.",
      alt: "Restaurant dining room with tables set for service",
      whyTitle: "Why a loyalty card works for restaurants",
      why: ["Lunch depends on regulars from nearby offices, shops and building sites. They eat out several times a week and often choose between three or four places. A reward they can see on their phone can tip the decision.", "Evening visits are further apart. A short programme of 5 visits stays within reach for a couple or family who come once a month."],
      rewards: [[10, "A free dish of the day", "For lunch guests who come often and already know your menu."], [5, "A free dessert or coffee", "For evenings: low cost for you and a pleasant way to end the meal."], [8, "10% off the next bill", "For a varied menu, when you’d rather not tie the reward to one dish."]],
      math: [16, 10, 5], mathText: "a €16 lunch and a dish of the day that costs you €5 in ingredients",
      placesTitle: "Where to put the QR code in a restaurant",
      places: [["On the tables", "Guests read a small table sign while they wait for their food, phone already in hand."], ["With the bill", "This is when your team can ask one simple question: “Do you have our loyalty card?”"], ["On takeaway bags", "Takeaway customers find the programme at home and can join in their own time."]],
      faq: [["Does a table of four count as four visits?", "Each person has their own card. If all four guests join, each one collects a visit. One card can only count one visit per day."], ["Can I limit the reward to lunch?", "Yes. You write the terms shown on the card, such as “valid Monday to Friday at lunchtime”."], ["Does it work for takeaway?", "Yes. The programme counts visits, not tables, so collecting an order can be rewarded like eating in."], ["Do I need a particular till system?", "No. The card opens in the phone’s browser and you follow the programme in an online dashboard."]]
    }
  },
  {
    id: "boulangerie", photo: "boulangerie",
    fr: {
      slug: "boulangerie", source: "boulangeries", name: "Boulangeries", anchor: "Carte de fidélité pour boulangerie",
      title: "Carte de fidélité boulangerie : gratuite, par QR code | SB Marketing",
      description: "Remplacez la carte à tampons de votre boulangerie par une carte digitale gratuite. Un QR code en caisse, sans application. Récompenses adaptées aux petits paniers.",
      h1: "La carte de fidélité digitale pour votre boulangerie",
      intro: "Vos clients passent souvent, pour de petits achats et avec peu de temps. La carte doit être aussi rapide que l’achat d’une baguette.",
      alt: "Croissants saupoudrés de sucre glace",
      whyTitle: "Ce qui change avec de petits paniers et des visites fréquentes",
      why: ["En boulangerie, un habitué peut passer plusieurs fois par semaine. Un programme trop court coûterait cher : 12 ou 15 visites donnent une récompense régulière sans peser sur chaque baguette vendue.", "La carte en carton pose un autre problème : elle se perd, se tache et ralentit la file du matin. Sur le téléphone, le client la retrouve toujours et vous n’avez plus de cartes à réimprimer."],
      rewards: [[15, "Une pâtisserie individuelle offerte", "Pour faire découvrir la vitrine aux clients qui n’achètent que du pain."], [10, "Une viennoiserie offerte", "Simple à annoncer en caisse et facile à produire le matin."], [12, "2 € offerts sur le prochain achat", "Pour laisser le choix, y compris sur les sandwichs et les formules."]],
      math: [4, 15, 1.2], mathText: "un panier moyen de 4 € et une pâtisserie qui vous coûte 1,20 € à produire",
      placesTitle: "Où placer le QR code dans une boulangerie",
      places: [["Avant la caisse", "Placé le long de la file, il occupe l’attente au lieu de ralentir le paiement."], ["Sur la vitrine", "Les clients le voient aussi en dehors du coup de feu du matin."], ["Sur les boîtes à gâteaux", "Un autocollant touche les clients du week-end, qui viennent pour une occasion."]],
      faq: [["L’inscription ralentit-elle la file d’attente ?", "Elle peut se faire hors de la file : le client scanne l’affiche, indique son prénom et son e-mail, puis garde sa carte sur son téléphone."], ["Un client qui vient matin et soir cumule-t-il deux visites ?", "Non. Une seule visite est comptée par jour et par carte, ce qui évite les abus sur les très petits achats."], ["Puis-je fixer un minimum d’achat ?", "Oui, dans les conditions que vous rédigez, par exemple « une visite dès 3 € d’achat ». Votre équipe l’applique en caisse."], ["Que faire des cartes à tampons en cours ?", "Le plus simple est d’honorer les cartes papier jusqu’à une date affichée en magasin et d’inscrire les clients à la carte digitale pendant cette période."]]
    },
    en: {
      slug: "bakeries", source: "bakeries", name: "Bakeries", anchor: "Loyalty card for bakeries",
      title: "Bakery Loyalty Card: Free, with a QR Code | SB Marketing",
      description: "Replace your bakery’s paper stamp card with a free digital one. One QR code at the till, no app to download, and rewards that suit small, frequent purchases.",
      h1: "The digital loyalty card for your bakery",
      intro: "Your customers come often, spend a little and don’t have much time. The card needs to be as quick as buying a loaf.",
      alt: "Croissants dusted with icing sugar",
      whyTitle: "What changes with small baskets and frequent visits",
      why: ["A bakery regular may call in several times a week. A programme that is too short would get expensive: 12 or 15 visits give customers a steady reward without eating into every loaf you sell.", "Paper cards bring another problem: they get lost, get stained and slow down the morning queue. On a phone, the card is always there and you have nothing to reprint."],
      rewards: [[15, "A free individual cake", "Introduces the cake counter to customers who only buy bread."], [10, "A free pastry", "Easy to explain at the till and easy to bake in the morning."], [12, "€2 off the next purchase", "Leaves the choice open, including sandwiches and meal deals."]],
      math: [4, 15, 1.2], mathText: "an average basket of €4 and a cake that costs you €1.20 to make",
      placesTitle: "Where to put the QR code in a bakery",
      places: [["Before the till", "Placed along the queue, it fills the wait instead of slowing down payment."], ["In the window", "Customers also see it outside the morning rush."], ["On cake boxes", "A sticker reaches weekend customers who come for a special occasion."]],
      faq: [["Will sign-ups slow down the queue?", "They can happen away from the queue: customers scan the poster, enter a first name and email, then keep the card on their phone."], ["Does someone who comes morning and evening collect two visits?", "No. Only one visit per day counts on each card, which prevents abuse on very small purchases."], ["Can I set a minimum spend?", "Yes, in the terms you write, such as “one visit for purchases of €3 or more”. Your team applies it at the till."], ["What about stamp cards already in use?", "The simplest way is to honour paper cards until a date displayed in the shop, and move customers to the digital card during that time."]]
    }
  },
  {
    id: "boucherie", photo: "boucherie",
    fr: {
      slug: "boucherie", source: "boucheries", name: "Boucheries", anchor: "Carte de fidélité pour boucherie",
      title: "Carte de fidélité boucherie : digitale et gratuite | SB Marketing",
      description: "Une carte de fidélité digitale gratuite pour boucherie et charcuterie : QR code au comptoir, sans application. Exemples de récompenses et calcul du coût réel.",
      h1: "La carte de fidélité digitale pour votre boucherie",
      intro: "Vos clients viennent pour la qualité et le conseil. La carte de fidélité les aide à garder l’habitude, même quand le supermarché affiche une promotion.",
      alt: "Plateau de viandes, de saucisses et d’herbes fraîches",
      whyTitle: "Fidéliser une clientèle qui vient chaque semaine",
      why: ["Le panier d’une boucherie est plus élevé que celui de beaucoup de commerces alimentaires, et la visite suit souvent le rythme des courses de la semaine. Avec 10 visites, un client hebdomadaire obtient sa récompense en un peu plus de deux mois.", "La récompense peut aussi servir à faire goûter. Offrir une préparation maison fait connaître votre savoir-faire mieux qu’une remise et protège le prix affiché de vos pièces nobles."],
      rewards: [[10, "5 € offerts sur le prochain achat", "Le repère le plus simple à comprendre, quel que soit le produit."], [8, "Une préparation maison offerte", "Merguez, farce ou terrine : le client découvre une spécialité qu’il pourra racheter."], [12, "10 % sur un colis de viande", "Pour encourager les gros achats des familles et la saison des barbecues."]],
      math: [25, 10, 5], mathText: "un panier moyen de 25 € et une remise de 5 €",
      placesTitle: "Où placer le QR code dans une boucherie",
      places: [["Sur le comptoir", "Le client scanne pendant que vous préparez et emballez sa commande."], ["Près du ticket d’attente", "Le samedi matin, l’attente est le meilleur moment pour s’inscrire."], ["Sur les sacs ou les commandes", "Utile pour les colis retirés par un autre membre de la famille."]],
      faq: [["La carte fonctionne-t-elle pour une boucherie halal ou une charcuterie ?", "Oui. Vous choisissez le nom du programme, la récompense et les conditions : elle s’adapte à votre gamme."], ["Puis-je exclure certaines pièces de la récompense ?", "Oui. Indiquez-le dans les conditions, par exemple « hors pièces maturées et colis »."], ["Peut-on changer la récompense pour l’été ou les fêtes ?", "Oui. Votre QR code est permanent et reste identique lorsque vous modifiez la récompense."], ["Proposez-vous d’autres services pour les bouchers ?", "Oui. SB Marketing accompagne aussi les boucheries sur leur visibilité locale, leurs réseaux sociaux et leur site internet."]],
      extra: ["/marketing-boucherie/", "Voir nos services marketing pour les boucheries"]
    },
    en: {
      slug: "butchers", source: "butcher-shops", name: "Butcher shops", anchor: "Loyalty card for butchers",
      title: "Butcher Shop Loyalty Card: Free & Digital | SB Marketing",
      description: "A free digital loyalty card for butchers and delis: one QR code on the counter and no app to download. See reward ideas and what a reward really costs you.",
      h1: "The digital loyalty card for your butcher shop",
      intro: "Customers come to you for quality and advice. A loyalty card helps them keep the habit, even when the supermarket runs an offer.",
      alt: "Board of fresh meat, sausages and herbs",
      whyTitle: "Keeping customers who shop every week",
      why: ["A butcher’s basket is larger than in many food shops, and visits often follow the weekly shop. With 10 visits, a weekly customer earns a reward in just over two months.", "The reward can also be a tasting. Giving away something you make yourself shows your skill better than a discount does, and protects the displayed price of your best cuts."],
      rewards: [[10, "€5 off the next purchase", "The easiest offer to understand, whatever the customer buys."], [8, "A free house speciality", "Sausages, stuffing or terrine: customers discover something they can buy again."], [12, "10% off a meat box", "Encourages larger family orders and barbecue-season purchases."]],
      math: [25, 10, 5], mathText: "an average basket of €25 and a €5 discount",
      placesTitle: "Where to put the QR code in a butcher shop",
      places: [["On the counter", "Customers scan while you prepare and wrap their order."], ["Where people queue", "On a Saturday morning, the wait is the best time to join."], ["On bags and orders", "Useful when another member of the family collects a meat box."]],
      faq: [["Does it work for a halal butcher or a deli?", "Yes. You choose the programme name, reward and terms, so it fits your range."], ["Can I exclude certain cuts from the reward?", "Yes. Say so in the terms, such as “excludes dry-aged cuts and meat boxes”."], ["Can I change the reward for summer or Christmas?", "Yes. Your QR code is permanent and stays the same when you change the reward."], ["Do you offer other services for butchers?", "Yes. SB Marketing also helps butchers with local visibility, social media and their website."]],
      extra: ["/butcher-marketing/", "See our marketing services for butchers"]
    }
  },
  {
    id: "cafe", photo: "cafe",
    fr: {
      slug: "cafe", source: "cafes", name: "Cafés", anchor: "Carte de fidélité pour café et coffee shop",
      title: "Carte de fidélité café et coffee shop gratuite | SB Marketing",
      description: "Le 10e café offert, sans carte en carton : carte de fidélité digitale gratuite pour café, coffee shop et salon de thé. QR code au comptoir, sans application.",
      h1: "La carte de fidélité digitale pour votre café",
      intro: "« Le dixième café offert » est une promesse que tout le monde comprend. Gardez le principe, sans les cartes en carton oubliées au fond d’un sac.",
      alt: "Trois personnes trinquent avec leurs cafés",
      whyTitle: "Le café offert, version téléphone",
      why: ["Le café est un achat d’habitude : même trajet, même heure, même commande. L’enjeu est de devenir l’étape fixe de ce trajet. Voir qu’il ne reste que deux visites avant la récompense aide à ne pas changer d’adresse.", "La récompense a aussi l’avantage d’être peu coûteuse à produire. Vous offrez une boisson au prix perçu élevé, alors que son coût en matières premières reste faible."],
      rewards: [[10, "Une boisson chaude offerte", "Le classique, compris sans explication par les habitués."], [8, "Un café offert", "Un objectif plus proche, utile pour lancer le programme ou un nouveau lieu."], [12, "Une pâtisserie maison offerte", "Pour amener les buveurs de café vers votre offre à manger."]],
      math: [4.5, 10, 0.9], mathText: "une consommation moyenne de 4,50 € et une boisson qui vous coûte 0,90 €",
      placesTitle: "Où placer le QR code dans un café",
      places: [["À côté de la machine", "Le client le voit pendant que sa boisson est préparée."], ["Sur les tables", "Ceux qui restent travailler ou discuter ont le temps de s’inscrire."], ["Sur les gobelets à emporter", "Un autocollant accompagne le client jusqu’au bureau et peut être vu par ses collègues."]],
      faq: [["Deux cafés achetés le même jour comptent-ils double ?", "Non. Le programme compte une visite par jour et par carte. Il récompense le retour du client, pas la quantité achetée."], ["Puis-je offrir n’importe quelle boisson de la carte ?", "C’est vous qui décidez. Précisez la limite dans les conditions, par exemple « une boisson chaude au choix, hors suppléments »."], ["La carte convient-elle à un salon de thé ?", "Oui. Le nombre de visites et la récompense se règlent librement parmi les options : un programme en 5 visites convient mieux à des clients moins fréquents."], ["Mes clients étrangers peuvent-ils l’utiliser ?", "Ils peuvent scanner le QR code sans installer d’application. Le formulaire d’inscription de la carte est actuellement en français."]]
    },
    en: {
      slug: "cafes", source: "cafes", name: "Cafés", anchor: "Loyalty card for cafés and coffee shops",
      title: "Coffee Shop Loyalty Card: Free & Digital | SB Marketing",
      description: "Offer the 10th coffee free without paper cards. A free digital loyalty card for cafés, coffee shops and tea rooms: one QR code and no app to download.",
      h1: "The digital loyalty card for your café or coffee shop",
      intro: "Everyone understands “your tenth coffee is free”. Keep the idea and lose the paper cards forgotten at the bottom of a bag.",
      alt: "Three people raising their coffees together",
      whyTitle: "The free coffee, now on a phone",
      why: ["Coffee is a habit: same route, same time, same order. The aim is to become the regular stop on that route. Seeing that only two visits remain before a reward helps people stay with you.", "The reward is also cheap to make. You give away a drink customers value highly, while the ingredients cost you little."],
      rewards: [[10, "A free hot drink", "The classic offer that regulars understand straight away."], [8, "A free coffee", "A closer goal, useful when launching the programme or a new café."], [12, "A free homemade cake", "Introduces coffee drinkers to your food."]],
      math: [4.5, 10, 0.9], mathText: "an average spend of €4.50 and a drink that costs you €0.90",
      placesTitle: "Where to put the QR code in a café",
      places: [["Beside the coffee machine", "Customers see it while their drink is being made."], ["On the tables", "People who stay to work or chat have time to join."], ["On takeaway cups", "A sticker travels to the office, where colleagues may see it too."]],
      faq: [["Do two coffees on the same day count twice?", "No. The programme counts one visit per card per day. It rewards coming back, not the quantity bought."], ["Can the reward be any drink on the menu?", "That’s up to you. Set the limit in the terms, such as “one hot drink of your choice, extras not included”."], ["Is it suitable for a tea room?", "Yes. You choose the visits and reward from the available options. A 5-visit programme suits customers who come less often."], ["Can English-speaking customers use it?", "They can scan the QR code without installing an app. The card’s sign-up form is currently in French."]]
    }
  },
  {
    id: "coiffure", photo: "coiffure",
    fr: {
      slug: "salon-de-coiffure", source: "salons-de-coiffure", name: "Salons de coiffure", anchor: "Carte de fidélité pour salon de coiffure",
      title: "Carte de fidélité coiffeur : digitale et gratuite | SB Marketing",
      description: "Carte de fidélité digitale gratuite pour salon de coiffure et barbier. QR code à l’accueil, sans application. Quel nombre de visites et quelle récompense choisir ?",
      h1: "La carte de fidélité digitale pour votre salon de coiffure",
      intro: "Entre deux rendez-vous, il se passe plusieurs semaines. La carte de fidélité garde votre salon présent sur le téléphone de vos clients.",
      alt: "Intérieur d’un salon de coiffure avec fauteuils et miroirs",
      whyTitle: "Adapter la fidélité à des visites espacées",
      why: ["Un client qui se fait couper les cheveux toutes les six semaines vient environ huit à neuf fois par an. Avec 10 visites à atteindre, la récompense semble lointaine. En coiffure, 5 visites forment un objectif plus motivant.", "Un barbier est dans une autre situation : certains clients reviennent toutes les deux ou trois semaines. Un programme en 8 ou 10 visites garde alors tout son sens."],
      rewards: [[5, "Un soin profond offert", "Le client essaie une prestation qu’il pourra ajouter à ses prochains rendez-vous."], [8, "10 € offerts sur la prochaine prestation", "Clair pour tous, de la coupe simple à la couleur."], [10, "Une taille de barbe offerte", "Pour les barbiers, dont les clients viennent plus souvent."]],
      math: [40, 5, 6], mathText: "une prestation moyenne de 40 € et un soin qui vous coûte 6 € en produits, hors temps de travail",
      placesTitle: "Où placer le QR code dans un salon de coiffure",
      places: [["Sur les miroirs", "Le client l’a devant les yeux pendant toute la prestation."], ["À l’accueil", "L’inscription se propose naturellement au paiement, en fixant le prochain rendez-vous."], ["Dans l’espace d’attente", "Quelques minutes suffisent pour créer la carte avant de passer au bac."]],
      faq: [["Combien de visites demander avant la récompense ?", "Pour un salon où les clients viennent toutes les cinq à huit semaines, commencez par 5 visites. Pour un barbier, 8 ou 10 visites conviennent mieux."], ["La récompense peut-elle être un produit ?", "Oui. Vous pouvez offrir un produit, une remise en euros, un pourcentage ou un avantage sur mesure."], ["La carte remplace-t-elle mon logiciel de rendez-vous ?", "Non. Elle gère la fidélité : inscriptions, visites et récompenses. Vous gardez votre outil de réservation habituel."], ["Puis-je récompenser seulement certaines prestations ?", "Oui. Précisez dans les conditions les prestations qui donnent droit à une visite et celles où la récompense peut être utilisée."]]
    },
    en: {
      slug: "hair-salons", source: "hair-salons", name: "Hair salons", anchor: "Loyalty card for hair salons and barbers",
      title: "Hair Salon Loyalty Card: Free & Digital | SB Marketing",
      description: "A free digital loyalty card for hair salons and barbers. One QR code at reception and no app to download. Learn how many visits and which reward to choose.",
      h1: "The digital loyalty card for your hair salon",
      intro: "Weeks go by between appointments. A loyalty card keeps your salon on your clients’ phones in the meantime.",
      alt: "Hair salon interior with chairs and mirrors",
      whyTitle: "Loyalty for visits that are weeks apart",
      why: ["A client who has a haircut every six weeks comes eight or nine times a year. A reward after 10 visits feels far away. For hair salons, 5 visits is a more motivating goal.", "Barbers are different: some clients return every two or three weeks, so a programme of 8 or 10 visits makes sense."],
      rewards: [[5, "A free deep-conditioning treatment", "Clients try a service they can add to future appointments."], [8, "€10 off the next service", "Clear for everyone, from a simple cut to a full colour."], [10, "A free beard trim", "For barbers, whose clients visit more often."]],
      math: [40, 5, 6], mathText: "an average service of €40 and a treatment that costs you €6 in products, not counting staff time",
      placesTitle: "Where to put the QR code in a hair salon",
      places: [["On the mirrors", "Clients have it in front of them for the whole appointment."], ["At reception", "It’s natural to mention it at payment, while booking the next visit."], ["In the waiting area", "A few minutes are enough to create the card before the hair wash."]],
      faq: [["How many visits should I ask for?", "If clients come every five to eight weeks, start with 5 visits. For a barber, 8 or 10 visits are a better fit."], ["Can the reward be a product?", "Yes. You can offer a product, money off, a percentage discount or a custom reward."], ["Does it replace my booking software?", "No. It handles loyalty: sign-ups, visits and rewards. You keep your usual booking tool."], ["Can I reward only certain services?", "Yes. Use the terms to say which services earn a visit and where the reward can be used."]]
    }
  },
  {
    id: "beaute", photo: "beaute",
    fr: {
      slug: "institut-de-beaute", source: "instituts-de-beaute", name: "Instituts de beauté", anchor: "Carte de fidélité pour institut de beauté",
      title: "Carte de fidélité institut de beauté gratuite | SB Marketing",
      description: "Carte de fidélité digitale gratuite pour institut de beauté, onglerie et spa. QR code en cabine ou à l’accueil, sans application. Idées de soins à offrir.",
      h1: "La carte de fidélité digitale pour votre institut de beauté",
      intro: "Épilation, ongles, soins du visage : vos prestations demandent un entretien régulier. La carte encourage vos clientes et clients à le faire chez vous.",
      alt: "Application d’un masque lors d’un soin du visage en institut",
      whyTitle: "Transformer un premier soin en rendez-vous régulier",
      why: ["Beaucoup de premières visites viennent d’une occasion : un mariage, des vacances, un bon cadeau. Proposer la carte dès ce premier rendez-vous donne un objectif pour la suite, au lieu de laisser la relation s’arrêter là.", "La récompense est aussi une façon de faire découvrir un autre soin. Une personne qui vient pour l’épilation n’a peut-être jamais essayé votre soin du visage. Offrir une version courte lui permet de le tester sans risque."],
      rewards: [[5, "Un soin du visage express offert", "Fait découvrir une prestation à plus forte valeur."], [8, "Une pose de vernis offerte", "Adapté aux ongleries, avec des visites toutes les trois à quatre semaines."], [10, "15 % sur le soin de votre choix", "Laisse la liberté de choisir, du modelage à l’épilation."]],
      math: [45, 5, 7], mathText: "une prestation moyenne de 45 € et un soin express qui vous coûte 7 € en produits, hors temps de travail",
      placesTitle: "Où placer le QR code dans un institut",
      places: [["À l’accueil", "Proposez la carte au paiement, en même temps que le prochain rendez-vous."], ["En cabine", "Une petite affiche discrète se lit avant ou après le soin."], ["Avec les bons cadeaux", "La personne qui reçoit le bon découvre votre programme dès sa première visite."]],
      faq: [["La carte convient-elle à une onglerie ou à un spa ?", "Oui. Elle convient aux activités où les visites se répètent. Ajustez le nombre de visites à votre rythme habituel."], ["Puis-je offrir un soin sans bloquer mes créneaux du samedi ?", "Oui. Indiquez dans les conditions les jours où la récompense est valable, par exemple du mardi au jeudi."], ["Quelles données sont demandées à la clientèle ?", "Le prénom et l’e-mail. Le nom et le téléphone sont facultatifs. Aucune information de santé ou sur les soins n’est demandée à l’inscription."], ["Une visite achetée avec un bon cadeau compte-t-elle ?", "C’est vous qui choisissez. Nous conseillons de la compter : c’est souvent la première visite d’une personne que vous voulez revoir."]]
    },
    en: {
      slug: "beauty-salons", source: "beauty-salons", name: "Beauty salons", anchor: "Loyalty card for beauty salons",
      title: "Beauty Salon Loyalty Card: Free & Digital | SB Marketing",
      description: "A free digital loyalty card for beauty salons, nail bars and spas. One QR code at reception and no app to download. See which treatments make good rewards.",
      h1: "The digital loyalty card for your beauty salon",
      intro: "Waxing, nails and facials all need regular upkeep. A loyalty card encourages clients to have it done with you.",
      alt: "Mask being applied during a facial treatment",
      whyTitle: "Turn a first treatment into a regular appointment",
      why: ["Many first visits come from an occasion: a wedding, a holiday or a gift voucher. Offering the card at that first appointment gives clients a goal, instead of letting the relationship end there.", "The reward can also introduce another treatment. Someone who comes for waxing may never have tried your facials. A free short version lets them try one without risk."],
      rewards: [[5, "A free express facial", "Introduces a higher-value treatment."], [8, "A free nail polish application", "Suits nail bars, where clients return every three to four weeks."], [10, "15% off a treatment of their choice", "Leaves the choice open, from massage to waxing."]],
      math: [45, 5, 7], mathText: "an average treatment of €45 and an express facial that costs you €7 in products, not counting staff time",
      placesTitle: "Where to put the QR code in a beauty salon",
      places: [["At reception", "Mention the card at payment, while booking the next appointment."], ["In the treatment room", "Clients can read a small, discreet sign before or after their treatment."], ["With gift vouchers", "The person who receives the voucher discovers your programme on their first visit."]],
      faq: [["Is it suitable for a nail bar or spa?", "Yes. It suits any business with repeat visits. Match the number of visits to how often clients usually come."], ["Can I offer a treatment without losing Saturday slots?", "Yes. Use the terms to say when the reward is valid, such as Tuesday to Thursday."], ["What information do clients provide?", "A first name and email address. Last name and phone number are optional. Sign-up doesn’t ask for any health or treatment information."], ["Does a visit paid for with a gift voucher count?", "That’s your choice. We suggest counting it: it’s often the first visit from someone you want to see again."]]
    }
  }
];
