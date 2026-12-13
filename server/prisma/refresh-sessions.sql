BEGIN;

CREATE TABLE "RefreshSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    CONSTRAINT "RefreshSession_user_id_fkey" FOREIGN KEY ("user_id")
        REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "RefreshToken" (
    "token_hash" TEXT NOT NULL PRIMARY KEY,
    "session_id" TEXT NOT NULL,
    "used_at" TIMESTAMP(3),
    CONSTRAINT "RefreshToken_session_id_fkey" FOREIGN KEY ("session_id")
        REFERENCES "RefreshSession"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "RefreshSession_user_id_expires_at_idx" ON "RefreshSession"("user_id", "expires_at");
CREATE INDEX "RefreshToken_session_id_idx" ON "RefreshToken"("session_id");

COMMIT;
