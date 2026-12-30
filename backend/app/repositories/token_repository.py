"""Database access for hashed tokens."""

from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.token import Token, TokenType


class TokenRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(
        self, user_id: int, token_type: TokenType, token_hash: str, expires_at: datetime
    ) -> Token:
        token = Token(
            user_id=user_id, type=token_type, token_hash=token_hash, expires_at=expires_at
        )
        self._session.add(token)
        self._session.flush()
        return token

    def get_by_hash(self, token_hash: str, token_type: TokenType) -> Token | None:
        """Includes used and expired tokens, so reuse can be detected."""
        statement = select(Token).where(
            Token.token_hash == token_hash, Token.type == token_type
        )
        return self._session.scalar(statement)

    def consume(self, token_hash: str, token_type: TokenType) -> int | None:
        """Mark a valid token as used and return its user id, or None.

        The check and the write are a single statement, so only one
        concurrent caller can succeed.
        """
        statement = (
            update(Token)
            .where(
                Token.token_hash == token_hash,
                Token.type == token_type,
                Token.used_at.is_(None),
                Token.expires_at > func.now(),
            )
            .values(used_at=func.now())
            .returning(Token.user_id)
        )
        return self._session.scalar(statement)

    def revoke_all(self, user_id: int, token_type: TokenType) -> None:
        """Invalidate every unused token of one type for a user."""
        statement = (
            update(Token)
            .where(
                Token.user_id == user_id,
                Token.type == token_type,
                Token.used_at.is_(None),
            )
            .values(used_at=func.now())
        )
        self._session.execute(statement)