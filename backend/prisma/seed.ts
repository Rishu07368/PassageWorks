import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const password = "PassageWorks!2026";
  const passwordHash = await bcrypt.hash(password, 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@passageworks.demo" },
    update: { passwordHash, accountStatus: "APPROVED" },
    create: { name: "Asha Menon", email: "admin@passageworks.demo", passwordHash, role: "ADMIN", accountStatus: "APPROVED" }
  });
  const engineer = await prisma.user.upsert({
    where: { email: "engineer@passageworks.demo" },
    update: { passwordHash, accountStatus: "APPROVED" },
    create: { name: "Rohan Iyer", email: "engineer@passageworks.demo", passwordHash, role: "ENGINEER", accountStatus: "APPROVED" }
  });
  await prisma.user.upsert({
    where: { email: "pedestrian@passageworks.demo" },
    update: { passwordHash, accountStatus: "APPROVED" },
    create: { name: "Winter Walker", email: "pedestrian@passageworks.demo", passwordHash, role: "PEDESTRIAN", accountStatus: "APPROVED" }
  });

  let project = await prisma.project.findFirst({ where: { name: "Lajpat Nagar Winter Corridor" } });
  if (!project) {
    project = await prisma.project.create({
      data: {
        name: "Lajpat Nagar Winter Corridor",
        description: "Synthetic pedestrian resilience upgrade for a fictional Indian urban corridor.",
        engineerId: engineer.id,
        locationName: "Ring Road Demonstration Corridor",
        status: "ACTIVE"
      }
    });
  }
  const zoneCount = await prisma.constructionZone.count({ where: { projectId: project.id } });
  if (zoneCount === 0) {
    await prisma.constructionZone.create({
      data: {
        projectId: project.id,
        name: "Central Market Footpath Closure",
        obstructionType: "CONSTRUCTION_OBSTRUCTION",
        geometry: JSON.stringify({ edge: "C-D", length: 45, walkway: false }),
        status: "ACTIVE",
        startTime: new Date("2026-12-18T06:00:00+05:30"),
        endTime: new Date("2027-02-28T20:00:00+05:30"),
        accessibilityImpact: "Narrow accessible alternate required"
      }
    });
  }

  if (await prisma.pedestrianReport.count() === 0) {
    await prisma.pedestrianReport.createMany({
      data: [
        { reporterId: null, location: "Central Market Crossing", issueType: "INACCESSIBLE_CROSSING", description: "Raised curb and temporary debris.", verificationStatus: "PENDING" },
        { reporterId: null, location: "Metro Gate 2", issueType: "LIGHTING", description: "Streetlight appears unlit after 18:30.", verificationStatus: "VERIFIED" }
      ]
    });
  }
  console.log("Seed complete", { admin: admin.email, engineer: engineer.email, password });
}

main().finally(() => prisma.$disconnect());
