"""Request and response shapes for authentication."""

from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    SecretStr,
    StringConstraints,
    ValidationInfo,
    field_validator,
)

from app.models.user import UserRole

SELF_SERVICE_ROLES = frozenset({UserRole.DRIVER, UserRole.OWNER})

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
# The upper bound stops very large inputs from wasting hashing time.
NewPassword = Annotated[SecretStr, Field(min_length=8, max_length=128)]


class PasswordPair(BaseModel):
    password: NewPassword
    confirm_password: SecretStr

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, value: SecretStr, info: ValidationInfo) -> SecretStr:
        password = info.data.get("password")
        if password and value.get_secret_value() != password.get_secret_value():
            raise ValueError("Passwords do not match")
        return value


class SignupRequest(PasswordPair):
    name: Name
    email: EmailStr
    role: UserRole
    accept_terms: Literal[True]

    @field_validator("role")
    @classmethod
    def role_is_self_service(cls, value: UserRole) -> UserRole:
        if value not in SELF_SERVICE_ROLES:
            raise ValueError("This role cannot be chosen at signup")
        return value


class LoginRequest(BaseModel):
    email: EmailStr
    password: Annotated[SecretStr, Field(max_length=128)]


class EmailRequest(BaseModel):
    email: EmailStr


class TokenRequest(BaseModel):
    token: Annotated[str, Field(min_length=1, max_length=128)]


class ResetPasswordRequest(PasswordPair, TokenRequest):
    pass


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    role: UserRole
    verified: bool


class AccessTokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserResponse


class MessageResponse(BaseModel):
    message: str