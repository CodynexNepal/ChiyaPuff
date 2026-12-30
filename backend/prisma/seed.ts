import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const categories = [
    { name: 'Startups & Entrepreneurship', slug: 'startups-entrepreneurship', description: 'Building, funding, and scaling ventures' },
    { name: 'Technology & Innovation', slug: 'technology-innovation', description: 'Software, AI, hardware, and deep tech' },
    { name: 'Business & Investment', slug: 'business-investment', description: 'Markets, strategy, and angel investing' },
    { name: 'Social Impact & Sustainability', slug: 'social-impact', description: 'Civic tech, climate, and community solutions' },
    { name: 'Design & Product', slug: 'design-product', description: 'UX, product strategy, and brand craft' },
  ];

  for (const cat of categories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      create: cat,
      update: cat,
    });
  }

  const adminEmail = 'admin@chiyaguff.com';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChiyaAdmin#2026!';
  const passwordHash = await bcrypt.hash(adminPassword, 12);

  await prisma.user.upsert({
    where: { email: adminEmail },
    create: {
      email: adminEmail,
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      emailVerified: true,
      isVerifiedProfile: true,
      onboardingCompleted: true,
      profile: {
        create: {
          fullName: 'Chiya Guff Admin',
          city: 'Kathmandu',
          profession: 'Platform Administrator',
          bio: 'Managing trust, safety, and community operations at Chiya Guff.',
        },
      },
      notificationPref: { create: {} },
    },
    update: {},
  });

  const demoEmail = 'demo@chiyaguff.com';
  const demoPasswordHash = await bcrypt.hash('ChiyaDemo#2026!', 12);

  await prisma.user.upsert({
    where: { email: demoEmail },
    create: {
      email: demoEmail,
      passwordHash: demoPasswordHash,
      role: UserRole.USER,
      emailVerified: true,
      isVerifiedProfile: true,
      onboardingCompleted: true,
      profile: {
        create: {
          fullName: 'Aarav Sharma',
          city: 'Kathmandu',
          profession: 'Founder & Product Engineer',
          experienceYears: 4,
          bio: 'Building developer tools and fintech products in Nepal. Always up for a cup of chiya.',
          discussionTopics: ['Bootstrapping', 'GTM', 'Angel Investing'],
          collaborationGoals: ['Co-founder networking', 'Peer feedback'],
          startupInterests: ['FinTech', 'SaaS'],
          completedGuffsCount: 7,
        },
      },
      skills: {
        create: [
          { name: 'TypeScript' },
          { name: 'React Native' },
          { name: 'Product Strategy' },
        ],
      },
      interests: {
        create: [
          { name: 'Startups' },
          { name: 'FinTech' },
          { name: 'SaaS' },
        ],
      },
      notificationPref: { create: {} },
    },
    update: {},
  });

  console.log('Seeded categories, admin user (admin@chiyaguff.com), and demo user (demo@chiyaguff.com)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
