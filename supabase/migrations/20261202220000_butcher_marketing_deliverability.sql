-- Preheader and improved default campaign copy for the marketing workflow.
alter table public.butcher_marketing_settings
  add column if not exists preheader text not null default '';

update public.butcher_marketing_settings
set subject = 'Une idée simple pour fidéliser les clients de {boucherie}',
    preheader = 'Une carte digitale sans application, prête à être activée pour votre boucherie.',
    body = E'Vos clients reviennent déjà chez vous. Et si chaque passage leur donnait une raison supplémentaire de revenir ?\n\nLes Artisans Bouchers vous propose une carte de fidélité digitale conçue pour les boucheries indépendantes. Un QR code suffit : aucune application à télécharger et aucune installation compliquée.\n\nConcrètement, vous pouvez :\n\n• choisir vos propres récompenses ;\n• suivre les passages de vos clients ;\n• les remercier et les relancer simplement ;\n• démarrer sans engagement.\n\nNous pouvons préparer votre carte avec le nom de votre boucherie et vous accompagner pour sa mise en place.\n\nSouhaitez-vous voir à quoi elle pourrait ressembler pour {boucherie} ?\n\nÀ bientôt,\n\nL’équipe Les Artisans Bouchers\nby SB Marketing',
    cta_label = 'Découvrir la carte fidélité',
    updated_at = now()
where key = 'loyalty_launch'
  and subject = 'Une carte de fidélité digitale gratuite pour votre boucherie';

notify pgrst, 'reload schema';
