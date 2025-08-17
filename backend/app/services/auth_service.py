"""
Authentication and user account service.
"""

from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import create_access_token, get_password_hash, verify_password
from app.models.user import User
from app.repositories import UserRepository
from app.schemas.auth import Token, UserCreate, UserLogin


class AuthService:
    """User registration and authentication orchestration."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._users = UserRepository(db)

    def register_user(self, user_in: UserCreate) -> User:
        existing = self._users.get_by_email(user_in.email)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered",
            )

        user = User(email=user_in.email, hashed_password=get_password_hash(user_in.password))
        self._users.add(user)
        self._db.commit()
        self._db.refresh(user)
        return user

    def login(self, user_in: UserLogin) -> Token:
        user = self._users.get_by_email(user_in.email)
        if not user or not verify_password(user_in.password, user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid credentials",
            )
        access_token = create_access_token(subject=str(user.id))
        return Token(access_token=access_token)
