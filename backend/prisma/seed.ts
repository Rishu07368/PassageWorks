/// <reference types="node" />

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createDemoSnapshot } from "../src/corridorState";

const prisma = new PrismaClient();

async function main() {
  // Read separate passwords from environment variables.
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const engineerPassword = process.env.SEED_ENGINEER_PASSWORD;
  const pedestrianPassword = process.env.SEED_PEDESTRIAN_PASSWORD;

  // Validate all passwords before creating accounts.
  if (
    !adminPassword || adminPassword.length < 16 ||
    !engineerPassword || engineerPassword.length < 16 ||
    !pedestrianPassword || pedestrianPassword.length < 16
  ) {
    throw new Error(
      "Set separate SEED_ADMIN_PASSWORD, SEED_ENGINEER_PASSWORD, and SEED_PEDESTRIAN_PASSWORD values (at least 16 characters each)."
    );
  }

  // Hash passwords independently.
  const [
    adminPasswordHash,
    engineerPasswordHash,
    pedestrianPasswordHash,
  ] = await Promise.all([
    bcrypt.hash(adminPassword, 10),
    bcrypt.hash(engineerPassword, 10),
    bcrypt.hash(pedestrianPassword, 10),
  ]);

  // Create or update administrator.
  const admin = await prisma.user.upsert({
    where: { email: "admin@passageworks.demo" },
    update: {
      passwordHash: adminPasswordHash,
      accountStatus: "APPROVED",
    },
    create: {
      name: "Asha Menon",
      email: "admin@passageworks.demo",
      passwordHash: adminPasswordHash,
      role: "ADMIN",
      accountStatus: "APPROVED",
    },
  });

  // Create or update engineer.
  const engineer = await prisma.user.upsert({
    where: { email: "engineer@passageworks.demo" },
    update: {
      passwordHash: engineerPasswordHash,
      accountStatus: "APPROVED",
    },
    create: {
      name: "Rohan Iyer",
      email: "engineer@passageworks.demo",
      passwordHash: engineerPasswordHash,
      role: "ENGINEER",
      accountStatus: "APPROVED",
    },
  });

  // Create or update pedestrian.
  await prisma.user.upsert({
    where: { email: "pedestrian@passageworks.demo" },
    update: {
      passwordHash: pedestrianPasswordHash,
      accountStatus: "APPROVED",
    },
    create: {
      name: "Winter Walker",
      email: "pedestrian@passageworks.demo",
      passwordHash: pedestrianPasswordHash,
      role: "PEDESTRIAN",
      accountStatus: "APPROVED",
    },
  });

  // Find or create the demonstration project.
  let project = await prisma.project.findFirst({
    where: { name: "Lajpat Nagar Winter Corridor" },
  });

  if (!project) {
    project = await prisma.project.create({
      data: {
        name: "Lajpat Nagar Winter Corridor",
        description:
          "Synthetic pedestrian resilience upgrade for a fictional Indian urban corridor.",
        engineerId: engineer.id,
        locationName: "Ring Road Demonstration Corridor",
        status: "ACTIVE",
      },
    });
  }

  // Create the demonstration construction zone if needed.
  const zoneCount = await prisma.constructionZone.count({
    where: { projectId: project.id },
  });

  if (zoneCount === 0) {
    await prisma.constructionZone.create({
      data: {
        projectId: project.id,
        name: "Central Market Footpath Closure",
        obstructionType: "CONSTRUCTION_OBSTRUCTION",
        geometry: JSON.stringify({
          edge: "C-D",
          length: 45,
          walkway: false,
        }),
        status: "ACTIVE",
        startTime: new Date("2026-12-18T06:00:00+05:30"),
        endTime: new Date("2027-02-28T20:00:00+05:30"),
        accessibilityImpact: "Narrow accessible alternate required",
      },
    });
  }

  // Initialize the first published project version if missing.
  const existingProject = await prisma.project.findUnique({
    where: { id: project.id },
    select: { activePublishedVersionId: true },
  });

  if (!existingProject?.activePublishedVersionId) {
    const snapshot = createDemoSnapshot();

    await prisma.$transaction(async (tx) => {
      const version = await tx.projectVersion.create({
        data: {
          projectId: project!.id,
          versionNumber: 1,
          snapshotJson: JSON.stringify(snapshot),
          summary: "Initial published demonstration corridor",
          committedById: engineer.id,
        },
      });

      await tx.project.update({
        where: { id: project!.id },
        data: { activePublishedVersionId: version.id },
      });

      await tx.projectActivity.create({
        data: {
          projectId: project!.id,
          actorId: engineer.id,
          action: "PUBLISHED",
          summary: "Initial corridor version 1 published",
        },
      });
    });
  }

  // Insert demonstration pedestrian reports if none exist.
  if ((await prisma.pedestrianReport.count()) === 0) {
    await prisma.pedestrianReport.createMany({
      data: [
        {
          reporterId: null,
          location: "Central Market Crossing",
          issueType: "INACCESSIBLE_CROSSING",
          description: "Raised curb and temporary debris.",
          verificationStatus: "PENDING",
        },
        {
          reporterId: null,
          location: "Metro Gate 2",
          issueType: "LIGHTING",
          description: "Streetlight appears unlit after 18:30.",
          verificationStatus: "VERIFIED",
        },
      ],
    });
  }

  console.log("Seed complete", {
    admin: admin.email,
    engineer: engineer.email,
  });
}

main()
  .catch((error) => {
    console.error("Database seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
