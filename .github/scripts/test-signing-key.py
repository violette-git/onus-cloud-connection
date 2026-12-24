"""Makes the signing key for ONUS test builds from a password, so every build gets the same key.

Android only installs an app over an older copy when both have the same certificate, byte for byte. The key and
the certificate are worked out from the password alone, so nothing has to be stored: same password, same key.
The password is the repo secret ANDROID_TEST_KEY_PASSWORD. APKs are public, so it has to be long and random.
Changing SALT, the name, the dates or the serial below changes the certificate, and phones would refuse the update.

Test builds only. The Play Store app needs its own, separate key.

Use: ANDROID_TEST_KEY_PASSWORD=... python3 test-signing-key.py <keystore to write>
Prints the certificate's SHA-256 and SHA-1 fingerprints, which are public.
"""
import datetime
import os
import sys

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID

SALT = b"com.spottventures.onus test signing key v1"
P256_ORDER = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
MIN_LENGTH = 32

# Pasting often adds a space or a line break at an end.
password = os.environ.get("ANDROID_TEST_KEY_PASSWORD", "").strip()
if len(password) < MIN_LENGTH or len(set(password)) < 10:
    sys.exit(f"The password has to be random and at least {MIN_LENGTH} characters long.")

seed = Scrypt(salt=SALT, length=48, n=2**18, r=8, p=1).derive(password.encode())
key = ec.derive_private_key(int.from_bytes(seed, "big") % (P256_ORDER - 1) + 1, ec.SECP256R1())

name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "ONUS test builds")])
cert = (
    x509.CertificateBuilder()
    .subject_name(name)
    .issuer_name(name)
    .public_key(key.public_key())
    .serial_number(1)
    .not_valid_before(datetime.datetime(2026, 1, 1))
    .not_valid_after(datetime.datetime(2056, 1, 1))
    .sign(key, hashes.SHA256(), ecdsa_deterministic=True)
)

# The name and password Android's build tools expect of a debug keystore. The file lives only while a build runs.
store = pkcs12.serialize_key_and_certificates(
    b"androiddebugkey", key, cert, None, serialization.BestAvailableEncryption(b"android")
)
with open(os.open(sys.argv[1], os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "wb") as f:
    f.write(store)
for label, kind in (("sha256", hashes.SHA256()), ("sha1", hashes.SHA1())):
    print(f"{label}={cert.fingerprint(kind).hex()}")
