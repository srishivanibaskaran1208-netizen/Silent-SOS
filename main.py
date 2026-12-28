import os, time, secrets, hashlib, smtplib
from pathlib import Path
from email.message import EmailMessage
import bcrypt, jwt
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Header, Depends, BackgroundTasks
from fastapi.responses import FileResponse
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import create_engine, ForeignKey, String, select, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, Session

load_dotenv(Path(__file__).with_name(".env"))
SECRET = os.getenv("JWT_SECRET_KEY") or ""
if len(SECRET) < 32: raise RuntimeError("Set JWT_SECRET_KEY (32+ characters)")
url = os.getenv("DATABASE_URL") or "sqlite:///sos.db"
engine = create_engine(url.replace("postgresql://", "postgresql+psycopg://", 1))
BASE = (os.getenv("FRONTEND_URL") or "http://localhost:8000").rstrip("/")
TTL = 24 * 3600

class Base(DeclarativeBase): pass
class User(Base):
    __tablename__="users"; id:Mapped[int]=mapped_column(primary_key=True); name:Mapped[str]=mapped_column(String(80)); email:Mapped[str]=mapped_column(String(254),unique=True); pw:Mapped[str]=mapped_column(String(100))
class Contact(Base):
    __tablename__="emergency_contacts"; id:Mapped[int]=mapped_column(primary_key=True); user_id:Mapped[int]=mapped_column(ForeignKey("users.id")); name:Mapped[str]=mapped_column(String(80)); email:Mapped[str]=mapped_column(String(254))
class Alert(Base):
    __tablename__="emergency_alerts"; id:Mapped[int]=mapped_column(primary_key=True); user_id:Mapped[int]=mapped_column(ForeignKey("users.id")); token_hash:Mapped[str]=mapped_column(String(64),unique=True); status:Mapped[str]=mapped_column(String(20),default="sent"); created:Mapped[float]=mapped_column()
class Location(Base):
    __tablename__="location_history"; id:Mapped[int]=mapped_column(primary_key=True); alert_id:Mapped[int]=mapped_column(ForeignKey("emergency_alerts.id")); lat:Mapped[float]=mapped_column(); lng:Mapped[float]=mapped_column(); accuracy:Mapped[float]=mapped_column(); at:Mapped[float]=mapped_column()
class Notice(Base):
    __tablename__="alert_notifications"; __table_args__=(UniqueConstraint("alert_id","email"),); id:Mapped[int]=mapped_column(primary_key=True); alert_id:Mapped[int]=mapped_column(ForeignKey("emergency_alerts.id")); email:Mapped[str]=mapped_column(String(254)); status:Mapped[str]=mapped_column(String(20),default="pending"); attempts:Mapped[int]=mapped_column(default=0)
Base.metadata.create_all(engine)

def db():
    with Session(engine) as s: yield s
def me(authorization: str = Header("")):
    try: return int(jwt.decode(authorization.removeprefix("Bearer "), SECRET, algorithms=["HS256"])["sub"])
    except Exception: raise HTTPException(401, "Please sign in")
def token(uid): return {"token": jwt.encode({"sub": str(uid), "exp": int(time.time())+TTL*7}, SECRET, "HS256")}
def sha(t): return hashlib.sha256(t.encode()).hexdigest()

class Login(BaseModel): email: EmailStr; password: str = Field(min_length=8, max_length=72)
class Signup(Login): name: str = Field(min_length=1, max_length=80)
class Person(BaseModel): name: str = Field(min_length=1, max_length=80); email: EmailStr
class Point(BaseModel): lat: float = Field(ge=-90, le=90); lng: float = Field(ge=-180, le=180); accuracy: float = Field(ge=0)

app = FastAPI()
@app.post("/api/signup")
def signup(b: Signup, s: Session = Depends(db)):
    if len(b.password.encode()) > 72: raise HTTPException(422, "Password too long")
    if s.scalar(select(User).where(User.email == b.email.lower())): raise HTTPException(409, "Email already registered")
    u = User(name=b.name, email=b.email.lower(), pw=bcrypt.hashpw(b.password.encode(), bcrypt.gensalt()).decode()); s.add(u); s.commit(); return token(u.id)
@app.post("/api/login")
def login(b: Login, s: Session = Depends(db)):
    u = s.scalar(select(User).where(User.email == b.email.lower()))
    if not u or len(b.password.encode()) > 72 or not bcrypt.checkpw(b.password.encode(), u.pw.encode()): raise HTTPException(401, "Wrong email or password")
    return token(u.id)

@app.get("/api/contacts")
def contacts(uid=Depends(me), s: Session = Depends(db)):
    return [{"id": c.id, "name": c.name, "email": c.email} for c in s.scalars(select(Contact).where(Contact.user_id == uid))]
@app.post("/api/contacts")
def add(b: Person, uid=Depends(me), s: Session = Depends(db)):
    if len(contacts(uid, s)) >= 5: raise HTTPException(400, "Limit is 5 contacts")
    s.add(Contact(user_id=uid, name=b.name, email=b.email)); s.commit(); return {}
@app.delete("/api/contacts/{cid}")
def remove(cid: int, uid=Depends(me), s: Session = Depends(db)):
    c = s.get(Contact, cid)
    if c and c.user_id == uid: s.delete(c); s.commit()
    return {}

def send(aid, raw):
    with Session(engine) as s:
        a = s.get(Alert, aid); u = s.get(User, a.user_id)
        p = s.scalar(select(Location).where(Location.alert_id == aid).order_by(Location.id.desc()))
        for n in s.scalars(select(Notice).where(Notice.alert_id == aid, Notice.status == "pending")).all():
            for i in range(3):
                n.attempts = i + 1
                try:
                    m = EmailMessage(); m["Subject"] = "EMERGENCY SOS ALERT – Immediate Attention Required"; m["From"] = os.environ["SENDER_EMAIL"]; m["To"] = n.email
                    m.set_content(f"An emergency SOS alert has been triggered.\n\nUser: {u.name}\nAlert ID: {aid}\nTime: {time.strftime('%Y-%m-%d %H:%M:%S UTC', time.gmtime(a.created))}\n\nCurrent Location:\nLatitude: {p.lat}\nLongitude: {p.lng}\n\nView Location on Google Maps:\nhttps://www.google.com/maps?q={p.lat},{p.lng}\n\nLive Location Tracking:\n{BASE}/track#{raw}\n\nPlease check on this person immediately.")
                    with smtplib.SMTP(os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT") or 587), timeout=15) as x:
                        x.starttls(context=__import__("ssl").create_default_context()); x.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"]); x.send_message(m)
                    n.status = "accepted"; break
                except Exception as e:
                    print("Email attempt failed:", type(e).__name__); n.status = "failed" if i == 2 else "pending"; time.sleep(2 ** i)
            s.commit()

def view(a, s):
    p = s.scalar(select(Location).where(Location.alert_id == a.id).order_by(Location.id.desc()))
    return {"status": a.status, "created": a.created, "location": p and {"lat": p.lat, "lng": p.lng, "accuracy": p.accuracy, "at": p.at}}
def own(aid, uid, s):
    a = s.get(Alert, aid)
    if not a or a.user_id != uid: raise HTTPException(404, "Alert not found")
    return a

@app.post("/api/alerts")
def trigger(b: Point, bg: BackgroundTasks, uid=Depends(me), s: Session = Depends(db)):
    old = s.scalar(select(Alert).where(Alert.user_id == uid, Alert.status != "resolved"))
    if old: return {"id": old.id}
    cs = contacts(uid, s)
    if not cs: raise HTTPException(400, "Add an emergency contact first")
    raw = secrets.token_urlsafe(32); a = Alert(user_id=uid, token_hash=sha(raw), created=time.time()); s.add(a); s.flush()
    s.add(Location(alert_id=a.id, at=time.time(), **b.model_dump()))
    for e in {c["email"] for c in cs}: s.add(Notice(alert_id=a.id, email=e))
    s.commit(); bg.add_task(send, a.id, raw); return {"id": a.id}
@app.get("/api/alerts")
def history(uid=Depends(me), s: Session = Depends(db)):
    return [{"id": a.id, **view(a, s), "emails": [{"to": n.email, "status": n.status} for n in s.scalars(select(Notice).where(Notice.alert_id == a.id))]} for a in s.scalars(select(Alert).where(Alert.user_id == uid).order_by(Alert.id.desc()).limit(20))]
@app.post("/api/alerts/{aid}/location")
def locate(aid: int, b: Point, uid=Depends(me), s: Session = Depends(db)):
    a = own(aid, uid, s)
    if a.status == "resolved": raise HTTPException(409, "Alert is resolved")
    last = view(a, s)["location"]
    if last and time.time() - last["at"] < 10: return {}
    s.add(Location(alert_id=aid, at=time.time(), **b.model_dump())); s.commit(); return {}
@app.post("/api/alerts/{aid}/resolve")
def resolve(aid: int, uid=Depends(me), s: Session = Depends(db)):
    own(aid, uid, s).status = "resolved"; s.commit(); return {}

def shared(x_track_token: str = Header(""), s: Session = Depends(db)):
    a = s.scalar(select(Alert).where(Alert.token_hash == sha(x_track_token)))
    if not a or a.status == "resolved" or time.time() - a.created > TTL: raise HTTPException(404, "This link has ended or is invalid")
    return a, s
@app.get("/api/track")
def track(x=Depends(shared)): return view(*x)
@app.post("/api/track/acknowledge")
def ack(x=Depends(shared)):
    a, s = x; a.status = "acknowledged"; s.commit(); return {}

STATIC = Path(__file__).parent.parent / "static"
@app.get("/")
def home(): return FileResponse(STATIC / "index.html")
@app.get("/track")
def page(): return FileResponse(STATIC / "track.html")
