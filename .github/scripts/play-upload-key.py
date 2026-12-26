"""Makes ONUS's upload key for Google Play from a password, so every build gets the same key.

Google Play signs the app people install with a key that Google holds. The upload key only shows Google that a
new version comes from us, and Google can replace it if it is ever lost. It has to be RSA, 2048 bits or more, so
the test key (test-signing-key.py) can't do this job. Like that one it is worked out from the repo secret
ANDROID_TEST_KEY_PASSWORD and stored nowhere. Its own SALT makes it a different key: neither tells anything
about the other. Changing SALT, the sizes or the certificate below changes the key, and Google would refuse the
next upload until the new certificate is registered in Play Console.

Use: ANDROID_TEST_KEY_PASSWORD=... STORE_PASSWORD=... python3 play-upload-key.py <keystore to write>
Prints the certificate's SHA-256 and SHA-1 fingerprints, which are public.
"""
import datetime
import hashlib
import math
import os
import sys

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID

SALT = b"com.spottventures.onus Google Play upload key v1"
PRIME_BITS = 1536  # two of these make a 3072 bit key
E = 65537
ROUNDS = 40
MIN_LENGTH = 32

password = os.environ.get("ANDROID_TEST_KEY_PASSWORD", "").strip()
if len(password) < MIN_LENGTH or len(set(password)) < 10:
    sys.exit(f"The password has to be random and at least {MIN_LENGTH} characters long.")
seed = Scrypt(salt=SALT, length=64, n=2**18, r=8, p=1).derive(password.encode())


def number(label: str, count: int, bits: int) -> int:
    """The same large number every time for the same seed, label and count."""
    return int.from_bytes(hashlib.shake_256(seed + f"|{label}|{count}".encode()).digest(bits // 8), "big")


SMALL = [n for n in range(3, 2000, 2) if all(n % d for d in range(3, math.isqrt(n) + 1, 2))]


def is_prime(n: int, label: str) -> bool:
    if any(n % s == 0 for s in SMALL):
        return False
    d, r = n - 1, 0
    while d % 2 == 0:
        d, r = d // 2, r + 1
    for i in range(ROUNDS):  # Miller-Rabin
        x = pow(number(f"{label} witness {i}", 0, PRIME_BITS + 64) % (n - 3) + 2, d, n)
        if x in (1, n - 1):
            continue
        for _ in range(r - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def prime(label: str) -> int:
    count = 0
    while True:
        # The two top bits make the product exactly 3072 bits long.
        n = number(label, count, PRIME_BITS) | (3 << (PRIME_BITS - 2)) | 1
        if math.gcd(n - 1, E) == 1 and is_prime(n, f"{label} {count}"):
            return n
        count += 1


p, q = prime("p"), prime("q")
if p < q:
    p, q = q, p
if (p - q).bit_length() < PRIME_BITS - 100:
    sys.exit("The two primes are too close together. Use another password.")
d = pow(E, -1, math.lcm(p - 1, q - 1))
key = rsa.RSAPrivateNumbers(
    p, q, d, rsa.rsa_crt_dmp1(d, p), rsa.rsa_crt_dmq1(d, q), rsa.rsa_crt_iqmp(p, q), rsa.RSAPublicNumbers(E, p * q)
).private_key()  # the library checks the numbers here

name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "ONUS Google Play upload")])
cert = (
    x509.CertificateBuilder()
    .subject_name(name)
    .issuer_name(name)
    .public_key(key.public_key())
    .serial_number(1)
    .not_valid_before(datetime.datetime(2026, 1, 1))
    .not_valid_after(datetime.datetime(2056, 1, 1))
    .sign(key, hashes.SHA256())
)

store = pkcs12.serialize_key_and_certificates(
    b"onus-upload", key, cert, None, serialization.BestAvailableEncryption(os.environ["STORE_PASSWORD"].encode())
)
with open(os.open(sys.argv[1], os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "wb") as f:
    f.write(store)
for label, kind in (("sha256", hashes.SHA256()), ("sha1", hashes.SHA1())):
    print(f"{label}={cert.fingerprint(kind).hex()}")
