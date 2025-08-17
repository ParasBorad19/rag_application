from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.schemas.auth import Token, UserCreate, UserLogin, UserOut
from app.services.auth_service import AuthService

router = APIRouter()


@router.post("/signup", response_model=UserOut)
def signup(user_in: UserCreate, db: Session = Depends(get_db)) -> UserOut:
    service = AuthService(db)
    user = service.register_user(user_in)
    return user  # FastAPI / Pydantic will map to UserOut


@router.post("/login", response_model=Token)
def login(user_in: UserLogin, db: Session = Depends(get_db)) -> Token:
    service = AuthService(db)
    return service.login(user_in)
