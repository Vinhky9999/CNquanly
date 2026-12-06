-- AlterTable
-- true = the End price was set automatically from the last tracked price when the auction ended and is not yet confirmed by the owner.
ALTER TABLE "ConsignmentItem" ADD COLUMN "endPriceAuto" BOOLEAN NOT NULL DEFAULT false;
