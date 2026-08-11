-- CreateTable
CREATE TABLE "Listener" (
    "id" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Listener_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Listener_seenAt_idx" ON "Listener"("seenAt");
