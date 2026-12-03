# Passkey retirement

Passkey sign-in, enrollment, MFA verification, API routes, client code, dependencies, and Prisma models were removed from GameEdu. Password and Google sign-in, TOTP, and recovery codes remain supported. Existing security sessions whose `authMethod` is `passkey` are rejected during session validation.

## Deployment and data safety

- Do not run a collection drop as part of the application deployment. Removing the Prisma models does not delete the existing MongoDB collections.
- Before any database cleanup, confirm the target cluster/database, take and verify a restorable backup or export of `PasskeyCredential` and `AuthChallenge`, and count both collections in a read-only dry run. Record the counts and backup location without exposing credential material in logs.
- Only after a separate production cleanup decision, delete those two collections or their documents in a controlled maintenance window. Verify the counts afterward. Do not delete `MfaAuthenticator`, `MfaRecoveryCode`, `UserAuthSession`, or user data.
- Roll back the application with the previous release if password, Google, or MFA regression appears. Restore the two collections from the verified backup only if Passkey functionality is intentionally restored; the retired application does not read them.
- Remove `AUTH_WEBAUTHN_ORIGIN`, `AUTH_WEBAUTHN_RP_ID`, and `AUTH_CHALLENGE_RETENTION_DAYS` from the hosting environment after the new release is verified.
