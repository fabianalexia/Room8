import json
from datetime import datetime
from room8_models import db


class User(db.Model):
    __tablename__ = "users"

    id            = db.Column(db.Integer, primary_key=True)
    email         = db.Column(db.String(255), unique=True, nullable=False, index=True)
    first_name    = db.Column(db.String(100))
    last_name     = db.Column(db.String(100))
    photo         = db.Column(db.String)
    password_hash = db.Column(db.String(255))

    # Basic profile
    bio           = db.Column(db.Text)
    age           = db.Column(db.Integer)
    budget        = db.Column(db.String(100))    # monthly housing budget

    # College identity
    school        = db.Column(db.String(200))    # university name
    class_year    = db.Column(db.String(30))     # Freshman / Sophomore / etc.
    major         = db.Column(db.String(200))

    # Housing preferences
    housing_type  = db.Column(db.String(30))     # on_campus / off_campus / either
    room_type     = db.Column(db.String(30))     # double / single / suite / apartment / any

    # Lifestyle / dorm preferences (JSON stored as text)
    dorm_prefs    = db.Column(db.Text)           # JSON string
    looking_for   = db.Column(db.Text)           # free text

    # Location & photo gallery
    location      = db.Column(db.String(200))
    photos        = db.Column(db.Text)           # JSON array of photo URLs

    # Onboarding completion flag
    profile_complete = db.Column(db.Boolean, nullable=False, default=False, server_default="0")

    # Email verification
    email_verified       = db.Column(db.Boolean, nullable=False, default=False, server_default="0")
    verification_token   = db.Column(db.String(200))

    # Password reset
    reset_token        = db.Column(db.String(200))
    reset_token_expiry = db.Column(db.DateTime)

    # JWT invalidation — tokens issued before this timestamp are rejected
    token_valid_after  = db.Column(db.DateTime)

    # Verification token expiry (48 hours from send time)
    verification_token_expiry = db.Column(db.DateTime)

    # Community member vs verified student
    # True  → registered with a .edu email (or manually verified)
    # False → registered with a personal email (community member)
    is_verified_student = db.Column(db.Boolean, nullable=False, default=False, server_default="0")

    # .edu ownership proven by a 6-digit emailed code
    edu_email            = db.Column(db.String(255), index=True)
    edu_verified         = db.Column(db.Boolean, nullable=False, default=False, server_default="0")
    edu_code_hash        = db.Column(db.String(255))
    edu_code_expiry      = db.Column(db.DateTime)
    edu_code_attempts    = db.Column(db.Integer, nullable=False, default=0, server_default="0")

    # Sign in with Apple: stable Apple user id
    apple_sub            = db.Column(db.String(255), unique=True, index=True)

    # App Store safety: terms acceptance and bans
    terms_accepted_at    = db.Column(db.DateTime)
    is_banned            = db.Column(db.Boolean, nullable=False, default=False, server_default="0")

    # Marketing: the ?src= tag on the link that brought them here (never sent to clients)
    signup_source        = db.Column(db.String(60), index=True)
    signed_up_at         = db.Column(db.DateTime, default=datetime.utcnow)

    # Photo verification (selfie with pose, reviewed by an admin)
    is_photo_verified   = db.Column(db.Boolean, nullable=False, default=False, server_default="0")
    photo_verified_at   = db.Column(db.DateTime)

    def get_dorm_prefs(self):
        if not self.dorm_prefs:
            return {}
        try:
            return json.loads(self.dorm_prefs)
        except Exception:
            return {}

    def get_photos(self):
        if not self.photos:
            return []
        try:
            return json.loads(self.photos)
        except Exception:
            return []

    def public_card(self):
        """Public serialization for non-own, non-match contexts (candidates, board).
        Identical to public() but omits email to prevent bulk harvesting."""
        data = self.public()
        data.pop("email", None)
        return data

    def public(self):
        name = f"{self.first_name or ''} {self.last_name or ''}".strip()
        return {
            "id":           self.id,
            "email":        self.email,
            "name":         name or self.email,
            "first_name":   self.first_name or "",
            "last_name":    self.last_name  or "",
            "photo":        self.photo,
            "bio":          self.bio,
            "age":          self.age,
            "budget":       self.budget,
            # college
            "school":       self.school,
            "class_year":   self.class_year,
            "major":        self.major,
            # housing
            "housing_type": self.housing_type,
            "room_type":    self.room_type,
            # lifestyle
            "dorm_prefs":   self.get_dorm_prefs(),
            "looking_for":  self.looking_for,
            # location & gallery
            "location":     self.location,
            "photos":       self.get_photos(),
            # onboarding
            "profile_complete": bool(self.profile_complete),
            # verification
            "email_verified":        bool(self.email_verified),
            "is_verified_student":   bool(self.is_verified_student),
            "is_photo_verified":     bool(self.is_photo_verified),
            "edu_verified":          bool(self.edu_verified),
            "terms_accepted":        bool(self.terms_accepted_at),
        }
