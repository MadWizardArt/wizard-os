-- New private knowledge atlas. Existing Museum and operational records are untouched.
CREATE TABLE "EmpyreanEntry" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleKey" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "museIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "fingerprint" TEXT NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EmpyreanEntry_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "EmpyreanSource" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "url" TEXT,
    "occurredAt" TIMESTAMP(3),
    "fingerprint" TEXT NOT NULL,
    CONSTRAINT "EmpyreanSource_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "EmpyreanRelation" (
    "id" TEXT NOT NULL,
    "fromId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    CONSTRAINT "EmpyreanRelation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EmpyreanEntry_fingerprint_key" ON "EmpyreanEntry"("fingerprint");
CREATE INDEX "EmpyreanEntry_titleKey_idx" ON "EmpyreanEntry"("titleKey");
CREATE INDEX "EmpyreanEntry_archivedAt_createdAt_idx" ON "EmpyreanEntry"("archivedAt", "createdAt");
CREATE UNIQUE INDEX "EmpyreanSource_entryId_fingerprint_key" ON "EmpyreanSource"("entryId", "fingerprint");
CREATE INDEX "EmpyreanSource_entryId_idx" ON "EmpyreanSource"("entryId");
CREATE UNIQUE INDEX "EmpyreanRelation_fromId_toId_key" ON "EmpyreanRelation"("fromId", "toId");
CREATE INDEX "EmpyreanRelation_toId_idx" ON "EmpyreanRelation"("toId");
ALTER TABLE "EmpyreanSource" ADD CONSTRAINT "EmpyreanSource_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "EmpyreanEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmpyreanRelation" ADD CONSTRAINT "EmpyreanRelation_fromId_fkey" FOREIGN KEY ("fromId") REFERENCES "EmpyreanEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmpyreanRelation" ADD CONSTRAINT "EmpyreanRelation_toId_fkey" FOREIGN KEY ("toId") REFERENCES "EmpyreanEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
