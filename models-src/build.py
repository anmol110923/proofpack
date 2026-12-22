# Run: Blender -b --factory-startup -P models-src/build.py -- <shape> <outdir>
import bpy, bmesh, math, sys
shape, out = sys.argv[sys.argv.index("--")+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
MATS = {}
def mat(n):
    if n not in MATS:
        MATS[n] = bpy.data.materials.new(n)
    return MATS[n]
def obj(name, verts, faces, fm, uvs, smooth=True):
    """faces: vertex index tuples, fm: material name per face, uvs: per-face list of uv"""
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    names = list(dict.fromkeys(fm))
    for n in names: me.materials.append(mat(n))
    uv = me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        p.material_index = names.index(fm[p.index]); p.use_smooth = smooth
        for k, li in enumerate(p.loop_indices): uv.data[li].uv = uvs[p.index][k]
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    return o
def lathe(name, prof, seg=96, ridges=None):
    """prof: list of (r, z, material of the span to the next point, v0, v1)"""
    V, F, M, U = [], [], [], []
    for i,(r,z,*_) in enumerate(prof):
        for s in range(seg+1):
            # u=0.5 faces the front (-Y)
            a = 2*math.pi*s/seg + math.pi/2
            rr = r*(1+(ridges[1]*(0.5+0.5*math.cos(a*ridges[0])) if ridges and ridges[2] <= i <= ridges[3] else 0))
            V.append((rr*math.cos(a), rr*math.sin(a), z))
    n = seg+1
    for i in range(len(prof)-1):
        m, v0, v1 = prof[i][2:5]
        for s in range(seg):
            a,b = i*n+s, i*n+s+1
            F.append((a,b,b+n,a+n)); M.append(m)
            U.append([(s/seg,v0),((s+1)/seg,v0),((s+1)/seg,v1),(s/seg,v1)])
    return obj(name, V, F, M, U)
def fillet(cx, cz, r, a0, a1, m, n=8):
    return [(cx+r*math.cos(math.radians(a0+(a1-a0)*i/n)), cz+r*math.sin(math.radians(a0+(a1-a0)*i/n)), m, 0, 0) for i in range(n+1)]

if shape == "can":
    R=.62; e=1e-4
    p  = [(e,.09,"metal",0,0),(.36,.07,"metal",0,0),(.44,.0,"metal",0,0)]
    p += fillet(.465,.02,.02,-90,0,"metal",4)
    p += [(.50,.07,"body",0,0),(.57,.13,"body",0,0),(.605,.18,"body",0,0),(R,.25,"label",0,1),(R,2.12,"body",0,0)]
    p += [(.615,2.17,"body",0,0),(.595,2.23,"body",0,0),(.56,2.30,"body",0,0),(.53,2.35,"body",0,0),(.52,2.375,"metal",0,0)]
    p += fillet(.525,2.40,.02,-60,180,"metal",10)
    p += [(.495,2.33,"metal",0,0),(.475,2.315,"metal",0,0),(.455,2.335,"metal",0,0),(e,2.335,"metal",0,0)]
    lathe("can", p)
    # pull tab: rounded plate with a finger hole, plus a rivet
    V,F=[],[]; N=40
    for z in (2.348,2.366):
        for s in range(N):
            a=2*math.pi*s/N
            V.append((.125*math.cos(a), -.03+.2*math.sin(a), z))
        for s in range(N):
            a=2*math.pi*s/N
            V.append((.07*math.cos(a), .06+.075*math.sin(a), z))
    for s in range(N):
        t=(s+1)%N; o0,i0,o1,i1=0,N,2*N,3*N
        F += [(o1+s,o1+t,i1+t,i1+s),(o0+t,o0+s,i0+s,i0+t),(o0+s,o0+t,o1+t,o1+s),(i0+t,i0+s,i1+s,i1+t)]
    obj("tab",V,F,["metal"]*len(F),[[(0,0)]*4]*len(F),False)
    r=lathe("rivet",[(.04,2.36,"metal",0,0),(.036,2.378,"metal",0,0),(1e-4,2.38,"metal",0,0)],24); r.location.y=-.1
elif shape == "bottle":
    R=.56; e=1e-4
    p=[(e,.03,"body",0,0),(.42,.02,"body",0,0)]+fillet(R-.07,.07,.07,-90,0,"body")
    p+=[(R,.3,"body",0,0),(R,1.56,"body",0,0)]
    p+=fillet(R-.26,1.6,.26,0,80,"body",16)+[(.27,1.87,"body",0,0),(.255,1.9,"body",0,0),(.255,1.95,"body",0,0),(e,1.95,"body",0,0)]
    lathe("bottle",p)
    lathe("label",[(R+.001,.27,"label",0,0),(R+.006,.272,"label",0,1),(R+.006,1.518,"label",1,1),(R+.001,1.52,"label",1,1)])
    c=[(.27,1.925,"accent",0,0),(.3,1.925,"accent",0,0),(.305,1.935,"accent",0,0),(.305,2.38,"accent",0,0)]+fillet(.275,2.385,.03,0,90,"accent")+[(e,2.415,"accent",0,0)]
    lathe("cap",c,288,(72,.02,2,3))
elif shape == "flask":
    # Steel bottle: powder-coated body and cap, two-part ring, carry strap on the right
    from mathutils import Vector, Matrix
    R=.344; N_=.252; e=1e-4; Z0,Z1=.03,1.86; K=1/(Z1-Z0)
    lathe("foot",[(e,.004,"foot",0,0),(R-.022,.004,"foot",0,0),(R-.010,.008,"foot",0,0),(R-.010,.03,"foot",0,0),(R-.03,.03,"foot",0,0)],128)
    def coat(pts,m="body"):
        """body spans carry real UVs, so the powder texture has one density everywhere"""
        out=[]; L=0
        for i,(r,z) in enumerate(pts):
            d=math.dist(pts[i],pts[i+1]) if i+1<len(pts) else 0
            out.append((r,z,m,L*K,(L+d)*K)); L+=d
        return out
    lathe("base",coat([(R-.010,.010),(R-.003,.013),(R,Z0)]),160)
    lathe("wall",[(R,Z0+(Z1-Z0)*i/90,"label",i/90,(i+1)/90) for i in range(91)],160)
    a_,b_=R-N_+.004,.262
    sh=[(R-a_+a_*math.cos(t*math.pi/2/28),Z1+b_*math.sin(t*math.pi/2/28)) for t in range(29)]
    lathe("shoulder",coat(sh+[(N_-.02,Z1+b_+.001)]),160)
    def band(n,r,z0,z1,b):
        lathe(n,[(r-.03,z0,"accent",0,0)]+fillet(r-b,z0+b,b,-90,0,"accent",5)+fillet(r-b,z1-b,b,0,90,"accent",5)+[(r-.03,z1,"accent",0,0)],160)
    lathe("gap",[(N_-.008,2.10,"foot",0,0),(N_-.008,2.24,"foot",0,0)],96)
    band("ring",N_+.007,2.124,2.182,.007); band("collar",N_+.004,2.1855,2.222,.004)
    c0=.028; cap=[(N_-.02,2.2235),(N_-.003,2.2235),(N_,2.2265)]+[(N_-c0+c0*math.cos(t*math.pi/2/10),2.478-c0+c0*math.sin(t*math.pi/2/10)) for t in range(11)]+[(N_*.5,2.484),(e,2.486)]
    lathe("cap",coat(cap),160)
    # strap parts are built in a radial plane: x = out from the bottle, z = up, y = thickness
    AZ=math.radians(-13)
    def place(o): o.data.transform(Matrix.Rotation(AZ,4,"Z")); o.data.update()
    def fix(o):
        bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free(); place(o)
    def rbox(name,cx,cz,w,d,h,b,tilt=0):
        bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
        for v in bm.verts: v.co.x*=w; v.co.y*=d; v.co.z*=h
        bmesh.ops.bevel(bm,geom=list(bm.edges),offset=b,segments=5,affect="EDGES",profile=.5)
        me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat("accent"))
        me.transform(Matrix.Translation((cx,0,cz)) @ Matrix.Rotation(tilt,4,"Y"))
        for q in me.polygons: q.use_smooth=True
        o=bpy.data.objects.new(name,me); sc.collection.objects.link(o)
        w_=o.modifiers.new("wn","WEIGHTED_NORMAL"); w_.keep_sharp=False; place(o)
    def sweep(name,path,hw,ht,seg=20,pw=.35):
        """closed ribbon: hw across (y), ht thick (in plane), softly squared"""
        n=len(path); V,F=[],[]
        for i in range(n):
            t=(path[(i+1)%n]-path[i-1]).normalized(); s_=Vector((0,1,0)); u_=s_.cross(t).normalized()
            for k in range(seg):
                a=2*math.pi*k/seg; ca,sa=math.cos(a),math.sin(a)
                V.append(tuple(path[i]+s_*hw*math.copysign(abs(ca)**pw,ca)+u_*ht*math.copysign(abs(sa)**pw,sa)))
        for i in range(n):
            for k in range(seg): F.append((i*seg+k,i*seg+(k+1)%seg,((i+1)%n)*seg+(k+1)%seg,((i+1)%n)*seg+k))
        fix(obj(name,V,F,["accent"]*len(F),[[(0,0)]*4]*len(F)))
    def loop(top,bot,rt,rb,n=24):
        """outline round two circles, in the xz plane"""
        d=(bot-top); L=d.length; ax=d/L; nx=Vector((-ax.z,0,ax.x)); g=math.asin((rb-rt)/L); P=[]
        pt=lambda c,r,a: c+(nx*math.cos(a)+ax*math.sin(a))*r
        for i in range(n+1): P.append(pt(bot,rb,-g+(math.pi+2*g)*i/n))
        A,B=P[-1],pt(top,rt,math.pi+g)
        for i in range(1,40): P.append(A.lerp(B,i/40))
        for i in range(n+1): P.append(pt(top,rt,math.pi+g+(math.pi-2*g)*i/n))
        A,B=P[-1],P[0]
        for i in range(1,40): P.append(A.lerp(B,i/40))
        return P
    rbox("lug",N_+.054,2.153,.123,.085,.05,.014)
    tl=math.radians(-9); dn=Vector((math.sin(-tl),0,-math.cos(tl)))
    p0=Vector((N_+.102,0,2.150))
    sweep("link",loop(p0+Vector((0,0,.028)),p0+dn*.055,.030,.030),.026,.0095,16,.6)
    c1=p0+dn*.155; rbox("clasp",c1.x,c1.z,.084,.062,.165,.012,tl)
    q0=c1+dn*.075; sweep("strap",loop(q0,q0+dn*.545,.027,.058),.027,.0175)
elif shape == "box":
    W,D,H=1.5,.62,2.2
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts: v.co.x*=W; v.co.y*=D; v.co.z=(v.co.z+.5)*H
    bmesh.ops.bevel(bm,geom=list(bm.edges),offset=.014,segments=3,affect='EDGES',profile=.5)
    me=bpy.data.meshes.new("box"); bm.to_mesh(me); bm.free()
    names=["label","back","side","body"]
    for n in names: me.materials.append(mat(n))
    uv=me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        n=p.normal; p.use_smooth=False
        # bevel strips join the panel they lean toward, so print runs over the edge
        if abs(n.z)>.8: k=3
        elif abs(n.x)>.72: k=2
        else: k=0 if n.y<0 else 1
        p.material_index=k
        for li in p.loop_indices:
            c=me.vertices[me.loops[li].vertex_index].co
            u={0:c.x/W+.5,1:.5-c.x/W,2:(c.y/D+.5) if n.x>0 else (.5-c.y/D),3:0}[k]
            uv.data[li].uv=(u,c.z/H)
    o=bpy.data.objects.new("box",me); sc.collection.objects.link(o)
    # tuck flap: a hair-thin raised panel leaving a visible seam on the lid
    x,y0,y1=W/2-.03,-D/2+.012,D/2-.05; z=H+.0035
    V=[(-x,y0,H-.002),(x,y0,H-.002),(x,y1,H-.002),(-x,y1,H-.002),(-x,y0,z),(x,y0,z),(x,y1,z),(-x,y1,z)]
    F=[(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    obj("flap",V,F,["body"]*5,[[(0,0)]*4]*5,False)
elif shape == "pouch":
    W,H=1.72,2.5; NU,NV=72,100
    ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(max(0,min(1,(x-a)/(b-a))))
    def depth(u,v):
        side=max(0,1-(abs(u)/.945)**2.6)**.72
        prof=(.30+.07*math.sin(math.pi*min(1,v/.62)))*(1-ss(.30,.875,v))
        return side*prof
    def pt(u,v,sg):
        d=depth(u,v)
        infl=1-ss(.7,.88,v)
        # soft creases, strongest below the zip and beside the side seals
        w =.011*math.sin(u*17+v*9)*math.sin(v*21+u*4)*ss(.35,.8,v)*(1-ss(.84,.9,v))*(1-u*u)
        w+=.010*math.sin(v*44+3*math.sin(v*11)+sg)*ss(.55,.88,abs(u))*(1-ss(.9,.95,abs(u)))*infl
        w+=.012*math.sin((abs(u)*1.4+v)*20)*ss(.5,.9,abs(u))*(1-ss(.0,.28,v))*(1-ss(.9,.95,abs(u)))
        zipb=.012*math.exp(-((v-.865)/.006)**2)+.012*math.exp(-((v-.845)/.006)**2)
        crimp=.0035*math.sin(v*H*150)*ss(.925,.93,v)
        x=u*W/2*(1-.055*math.sin(math.pi*min(1,v/.85))*(1-ss(.8,.9,v)))
        y=d+w+zipb*(1-ss(.9,.94,abs(u)))+crimp+.006
        z=v*H+.055*(1-ss(0,.12,v))*(abs(u)**3)*1.0
        return (x,-sg*y,z)
    V,F,M,U=[],[],[],[]
    for sg,m in ((1,"label"),(-1,"back")):
        b=len(V)
        for j in range(NV+1):
            for i in range(NU+1): V.append(pt(-1+2*i/NU,j/NV,sg))
        for j in range(NV):
            for i in range(NU):
                a=b+j*(NU+1)+i; q=[a,a+1,a+NU+2,a+NU+1]
                t=[(i/NU,j/NV),((i+1)/NU,j/NV),((i+1)/NU,(j+1)/NV),(i/NU,(j+1)/NV)]
                if sg<0:
                    q.reverse(); t=[(1-x,y) for x,y in reversed(t)]
                F.append(tuple(q)); M.append(m); U.append(t)
    off=(NU+1)*(NV+1); g=len(V); K=8
    # gusset: sheet arched up between the two bottom edges
    for k in range(K+1):
        t=k/K
        for i in range(NU+1):
            f,bk=V[i],V[off+i]
            V.append((f[0],f[1]*(1-t)+bk[1]*t,f[2]+.16*math.sin(math.pi*t)*max(0,1-abs(-1+2*i/NU)**2)))
    for k in range(K):
        for i in range(NU):
            a=g+k*(NU+1)+i; F.append((a,a+NU+1,a+NU+2,a+1)); M.append("body"); U.append([(0,0)]*4)
    # close the side and top edges
    top=NV*(NU+1)
    for i in range(NU):
        F.append((top+i,top+i+1,off+top+i+1,off+top+i)); M.append("body"); U.append([(0,0)]*4)
    for j in range(NV):
        for i,fl in ((0,True),(NU,False)):
            a=j*(NU+1)+i; q=(a,a+NU+1,off+a+NU+1,off+a)
            F.append(q if fl else q[::-1]); M.append("body"); U.append([(0,0)]*4)
    obj("pouch",V,F,M,U)
    # degassing valve, tilted to the surface
    v=.775; p0=pt(0,v-.02,1); p1=pt(0,v+.02,1); c=pt(0,v,1)
    val=lathe("valve",[(.085,-.01,"accent",0,0),(.085,.008,"accent",0,0),(.075,.016,"accent",0,0),(.05,.016,"accent",0,0),(.045,.01,"accent",0,0),(1e-4,.01,"accent",0,0)],48)
    val.rotation_euler=(math.pi/2-math.atan2(p1[1]-p0[1],p1[2]-p0[2]),0,0); val.location=(c[0],c[1]-.004,c[2])

elif shape == "tub":
    R=.8; e=1e-4
    p=[(e,.03,"body",0,0),(.6,.02,"body",0,0)]+fillet(R-.08,.08,.08,-90,0,"body")
    p+=[(R,.2,"body",0,0),(R,1.62,"body",0,0)]+fillet(R-.1,1.66,.1,0,80,"body",10)+[(.7,1.79,"body",0,0),(e,1.79,"body",0,0)]
    lathe("tub",p)
    lathe("label",[(R+.001,.17,"label",0,0),(R+.006,.172,"label",0,1),(R+.006,1.598,"label",1,1),(R+.001,1.6,"label",1,1)],128)
    c=[(.74,1.785,"accent",0,0),(.795,1.785,"accent",0,0),(.805,1.8,"accent",0,0),(.805,2.12,"accent",0,0)]+fillet(.765,2.13,.04,0,90,"accent")+[(.7,2.17,"accent",0,0),(.68,2.15,"accent",0,0),(e,2.15,"accent",0,0)]
    lathe("lid",c,480,(120,.012,2,3))
elif shape == "jar":
    R=1.0; e=1e-4
    p=[(e,.04,"body",0,0),(.78,.02,"body",0,0)]+fillet(R-.12,.12,.12,-90,0,"body",14)
    p+=[(R,.96,"body",0,0)]+fillet(R-.05,.98,.05,0,90,"body")+[(e,1.03,"body",0,0)]
    lathe("jar",p,160)
    lathe("label",[(R+.001,.15,"label",0,0),(R+.005,.152,"label",0,1),(R+.005,.928,"label",1,1),(R+.001,.93,"label",1,1)],160)
    c=[(.9,1.045,"accent",0,0),(1.0,1.045,"accent",0,0),(1.01,1.055,"accent",0,0),(1.01,1.45,"accent",0,0)]+fillet(.95,1.46,.06,0,90,"accent",12)+[(e,1.525,"accent",0,0)]
    lathe("lid",c,160)
elif shape == "dropper":
    R=.52; e=1e-4
    p=[(e,.04,"body",0,0),(.38,.02,"body",0,0)]+fillet(R-.08,.08,.08,-90,0,"body",12)
    p+=[(R,.2,"body",0,0),(R,1.3,"body",0,0)]+fillet(R-.2,1.3,.2,0,82,"body",16)+[(.24,1.515,"body",0,0),(.225,1.54,"body",0,0),(.225,1.6,"body",0,0),(e,1.6,"body",0,0)]
    lathe("dropper",p)
    lathe("label",[(R+.001,.17,"label",0,0),(R+.005,.172,"label",0,1),(R+.005,1.258,"label",1,1),(R+.001,1.26,"label",1,1)])
    c=[(.24,1.565,"accent",0,0),(.265,1.565,"accent",0,0),(.27,1.575,"accent",0,0),(.27,1.86,"accent",0,0)]+fillet(.25,1.865,.02,0,90,"accent",6)+[(e,1.885,"accent",0,0)]
    lathe("collar",c,288,(60,.02,2,3))
    b=[(.19,1.88,"accent",0,0),(.2,1.9,"accent",0,0),(.2,1.95,"accent",0,0),(.165,1.99,"accent",0,0),(.15,2.05,"accent",0,0),(.152,2.25,"accent",0,0),(.148,2.36,"accent",0,0)]
    b+=[(.148*math.cos(math.radians(a)),2.36+.13*math.sin(math.radians(a)),"accent",0,0) for a in range(12,90,12)]+[(e,2.49,"accent",0,0)]
    lathe("bulb",b,64)
elif shape == "pump":
    R=.56; e=1e-4
    p=[(e,.04,"body",0,0),(.4,.02,"body",0,0)]+fillet(R-.09,.09,.09,-90,0,"body",12)
    p+=[(R,.22,"body",0,0),(R,1.62,"body",0,0)]+fillet(R-.22,1.62,.22,0,82,"body",16)+[(.24,1.855,"body",0,0),(.23,1.93,"body",0,0),(e,1.93,"body",0,0)]
    lathe("pump",p)
    lathe("label",[(R+.001,.2,"label",0,0),(R+.005,.202,"label",0,1),(R+.005,1.558,"label",1,1),(R+.001,1.56,"label",1,1)])
    c=[(.24,1.88,"accent",0,0),(.275,1.88,"accent",0,0),(.28,1.89,"accent",0,0),(.28,2.08,"accent",0,0)]+fillet(.25,2.085,.03,0,90,"accent",6)+[(.13,2.12,"accent",0,0),(.12,2.17,"accent",0,0),(e,2.17,"accent",0,0)]
    lathe("collar",c,288,(60,.02,2,3))
    lathe("stem",[(.065,2.16,"accent",0,0),(.065,2.36,"accent",0,0)],32)
    lathe("head",[(e,2.33,"accent",0,0),(.15,2.33,"accent",0,0),(.165,2.345,"accent",0,0),(.165,2.44,"accent",0,0)]+fillet(.135,2.445,.03,0,90,"accent",6)+[(e,2.48,"accent",0,0)],64)
    # nozzle: a rounded tube sweeping forward-left and dipping at the tip
    V,F=[],[]; N,K=24,14; d=(-.62,-.785)
    for k in range(K+1):
        t=k/K; L=.1+.52*t; drop=.1*max(0,(t-.6)/.4)**2; r=.062-.02*t
        for i in range(N):
            a=2*math.pi*i/N; side=r*1.25*math.cos(a); up=r*math.sin(a)
            V.append((d[0]*L-d[1]*side,d[1]*L+d[0]*side,2.405-drop+up))
    for k in range(K):
        for i in range(N):
            j=(i+1)%N; F.append((k*N+i,k*N+j,(k+1)*N+j,(k+1)*N+i))
    F.append(tuple(K*N+i for i in range(N)))
    n=obj("nozzle",V,F,["accent"]*len(F),[[(0,0)]*len(f) for f in F])
    bm=bmesh.new(); bm.from_mesh(n.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(n.data); bm.free()
elif shape == "tube":
    Z0,Z1=.42,2.5; NU,NV=96,70; W1=.76
    def ring(t):
        k=t*t*(3-2*t)*.35+t*.65
        a=.5+(W1-.5)*k; b=.5*(1-min(1,t/.93)**1.35)+.014
        return a,b
    V,F,M,U=[],[],[],[]
    for sg,m in ((-1,"label"),(1,"back")):
        base=len(V)
        for j in range(NV+1):
            t=j/NV; a,b=ring(t); z=Z0+(Z1-Z0)*t
            for i in range(NU+1):
                th=math.pi*(1-i/NU); crimp=.004*math.sin(t*330) if t>.94 else 0
                V.append((a*math.cos(th), sg*(b*math.sin(th)**.95 if i not in (0,NU) else 0)+sg*crimp, z))
        for j in range(NV):
            for i in range(NU):
                p0=base+j*(NU+1)+i; q=[p0,p0+1,p0+NU+2,p0+NU+1]
                uv=[(V[k][0]/(2*W1)+.5,(V[k][2]-Z0)/(Z1-Z0)) for k in q]
                if sg>0: q=q[::-1]; uv=[(1-x,y) for x,y in uv[::-1]]
                F.append(tuple(q)); M.append(m); U.append(uv)
    obj("tube",V,F,M,U)
    e=1e-4
    lathe("shoulder",[(.44,.40,"body",0,0),(.485,.405,"body",0,0),(.5,.425,"body",0,0)])
    lathe("cap",[(e,.015,"accent",0,0),(.4,.0,"accent",0,0)]+fillet(.43,.03,.03,-90,0,"accent",6)+[(.465,.38,"accent",0,0),(.455,.402,"accent",0,0),(e,.404,"accent",0,0)],128)

elif shape == "slimcan":
    R=.5; e=1e-4
    p  = [(e,.08,"metal",0,0),(.31,.06,"metal",0,0),(.385,.0,"metal",0,0)]+fillet(.405,.018,.018,-90,0,"metal",4)
    p += [(.43,.05,"body",0,0),(.475,.085,"body",0,0),(.493,.11,"body",0,0),(R,.14,"label",0,1),(R,2.17,"body",0,0)]
    p += [(.497,2.2,"body",0,0),(.485,2.24,"body",0,0),(.468,2.285,"body",0,0),(.456,2.32,"body",0,0),(.452,2.335,"metal",0,0)]
    p += fillet(.456,2.355,.018,-60,180,"metal",10)
    p += [(.43,2.295,"metal",0,0),(.413,2.282,"metal",0,0),(.395,2.3,"metal",0,0),(e,2.3,"metal",0,0)]
    lathe("slimcan", p, 128)
    V,F=[],[]; N=40
    for z in (2.312,2.328):
        for s in range(N):
            a=2*math.pi*s/N; V.append((.105*math.cos(a), -.03+.17*math.sin(a), z))
        for s in range(N):
            a=2*math.pi*s/N; V.append((.058*math.cos(a), .045+.062*math.sin(a), z))
    for s in range(N):
        t=(s+1)%N; o0,i0,o1,i1=0,N,2*N,3*N
        F += [(o1+s,o1+t,i1+t,i1+s),(o0+t,o0+s,i0+s,i0+t),(o0+s,o0+t,o1+t,o1+s),(i0+t,i0+s,i1+s,i1+t)]
    obj("tab",V,F,["metal"]*len(F),[[(0,0)]*4]*len(F),False)
    r=lathe("rivet",[(.034,2.324,"metal",0,0),(.03,2.34,"metal",0,0),(1e-4,2.342,"metal",0,0)],24); r.location.y=-.09
elif shape == "perfume":
    W,H,D=1.0,1.736,.46
    def block(name,w,d,z0,z1,bev,m,seg=5):
        bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
        for v in bm.verts: v.co.x*=w; v.co.y*=d; v.co.z=z0+(v.co.z+.5)*(z1-z0)
        bmesh.ops.bevel(bm,geom=list(bm.edges),offset=bev,segments=seg,affect='EDGES',profile=.5)
        me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat(m))
        for q in me.polygons: q.use_smooth=True
        me.uv_layers.new(name="UVMap"); o=bpy.data.objects.new(name,me); sc.collection.objects.link(o)
        w_=o.modifiers.new("n","WEIGHTED_NORMAL"); w_.keep_sharp=False; return o
    block("glass",W,D,0,H,.03,"glass")
    block("neck",.5,.3,H-.004,H+.02,.004,"metal",2)
    block("cap",.985,.445,H+.004,H+.584,.014,"accent",4)
    # the cavity: square shoulders, generously rounded bottom corners, thick glass foot
    a,r,zb,zt,dy=.42,.115,.34,H-.045,.135; pts=[]
    for cx,cz,a0 in ((a-r,zb+r,-90),(a-.02,zt-.02,0),(-a+.02,zt-.02,90),(-a+r,zb+r,180)):
        rr=r if cz<1 else .02
        pts+=[(cx+rr*math.cos(math.radians(a0+90*i/10)),cz+rr*math.sin(math.radians(a0+90*i/10))) for i in range(11)]
    n=len(pts); V,F,U=[],[],[]; cz=(zb+zt)/2
    rings=[(-dy,.965),(-dy+.008,.985),(-dy+.03,1),(dy-.03,1),(dy-.008,.985),(dy,.965)]
    for y,k in rings: V+=[(x*k,y,cz+(z-cz)*k) for x,z in pts]
    for j in range(len(rings)-1): F+=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for i in range(n)]
    F+=[tuple(range(n))[::-1][::-1],tuple((len(rings)-1)*n+i for i in range(n))[::-1]]
    U=[[(V[k][0]/(2*a)+.5,(V[k][2]-zb)/(zt-zb)) for k in f] for f in F]
    o=obj("liquid",V,F,["liquid"]*len(F),U)
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free()
    m_=o.modifiers.new("n","WEIGHTED_NORMAL")
    y=D/2+.0025; x=W/2-.03; z0,z1=.03,H-.03
    uv=[((x_/W)+.5,z/H) for x_,z in ((-x,z0),(x,z0),(x,z1),(-x,z1))]
    obj("print",[(-x,-y,z0),(x,-y,z0),(x,-y,z1),(-x,-y,z1)],[(0,1,2,3)],["label"],[uv],False)
    obj("printback",[(x,y,z0),(-x,y,z0),(-x,y,z1),(x,y,z1)],[(0,1,2,3)],["back"],[uv],False)
elif shape == "sneaker":
    import numpy as np
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import delaunay_2d_cdt
    # Design space: x runs heel to toe, 130..810 across and 400..750 down, matching the panel drawing in lib/sneaker.ts
    K=.003957
    gy=lambda px: 712+26*min(1,max(0,(px-145)/415))
    X=lambda px:(px-470)*K
    def side(x,z): px=x/K+470; return ((px-130)/680, 1-(gy(px)-z/K-400)/350)
    lin=lambda xs,ys:(lambda x:float(np.interp(x,xs,ys)))
    def smooth(xs,ys):
        g=np.linspace(xs[0],xs[-1],600); v=np.interp(g,xs,ys); k=np.hanning(41); k/=k.sum()
        v=np.convolve(np.pad(v,20,mode="edge"),k,"valid"); return lambda x:float(np.interp(x,g,v))
    top=smooth([-1.3,-1.17,-1.08,-.97,-.8,-.64,-.52,-.42,-.32,-.1,.416,.61,.75,.91,1.15,1.35],[1.03,1.03,.93,.80,.742,.765,.90,1.04,1.115,1.05,.865,.745,.64,.585,.545,.52])
    foot=smooth([-1.35,-1.24,-.9,-.65,0,.9,1.35],[.325,.32,.288,.273,.273,.277,.292])
    lift=lambda x:.085*max(0,(x-.72)/.58)**2+.012*max(0,(-1.0-x)/.3)**2
    B=[(-1.24,0),(-1.15,-.22),(-.9,-.325),(-.5,-.335),(-.1,-.36),(.3,-.42),(.7,-.47),(1.0,-.42),(1.2,-.2),(1.25,.04),(1.17,.25),(.95,.4),(.6,.43),(.1,.345),(-.3,.3),(-.6,.3),(-.92,.31),(-1.15,.21)]
    E=[(-1.13,0),(-1.07,-.13),(-.87,-.215),(-.58,-.235),(-.36,-.19),(-.05,-.135),(.3,-.11),(.52,-.08),(.6,-.03),(.61,0),(.6,.03),(.52,.08),(.3,.11),(-.05,.135),(-.36,.19),(-.58,.235),(-.87,.215),(-1.07,.13)]
    def loop(P,n):
        P=np.array(P); m=len(P); out=[]
        for i in range(n):
            q=i*m/n; k=int(q); f=q-k; a,b,c,d=(P[(k+j)%m] for j in(-1,0,1,2))
            out.append(.5*((2*b)+(-a+c)*f+(2*a-5*b+4*c-d)*f*f+(-a+3*b-3*c+d)*f**3))
        return np.array(out)
    def normals(L):
        t=np.roll(L,-1,0)-np.roll(L,1,0); nn=np.stack([t[:,1],-t[:,0]],1); return nn/np.linalg.norm(nn,axis=1)[:,None]
    NT,NS=432,56; LB,LE=loop(B,NT),loop(E,NT); NB,NE=normals(LB),normals(LE)
    st=lambda a,b,x:(lambda t:t*t*(3-2*t))(max(0,min(1,(x-a)/(b-a))))
    V,F,M=[],[],[]
    ringcount=0
    for j in range(NS+1):
        th=math.pi/2*(j/NS)
        for i in range(NT):
            b,e_=LB[i],LE[i]; n_=2/(2.25+1.0*st(.35,1.05,b[0])); h=1-max(0,math.cos(th))**n_; v=math.sin(th)**n_
            # a little belly in the quarter keeps the wall from looking like a cone
            belly=.022*math.sin(math.pi*v)*(1-st(.4,.9,b[0]))
            q=b*(1-h)+e_*h+NB[i]*belly; zf=foot(b[0])-.035
            V.append((q[0],q[1],zf+(top(q[0])-zf)*v))
    ringcount=NS+1
    # padded collar: roll over the edge and run down inside as lining
    for a_ in range(1,9):
        a=math.pi*a_/8
        for i in range(NT):
            pad=.034*(1-st(-.42,-.1,LE[i][0]))+.012; q=LE[i]-NE[i]*pad*(1-math.cos(a))
            V.append((q[0],q[1],top(LE[i][0])+pad*.9*math.sin(a)))
    for dz,din in ((.06,.0),(.2,.01),(.42,.03),(.62,.05)):
        for i in range(NT):
            pad=.034*(1-st(-.42,-.1,LE[i][0]))+.012; q=LE[i]-NE[i]*(2*pad+din*.6); z=max(.36,top(LE[i][0])-dz); V.append((q[0],q[1],z))
    rows=NS+1+8+4
    for j in range(rows-1):
        for i in range(NT):
            a,b=j*NT+i,j*NT+(i+1)%NT; F.append((a,b,b+NT,a+NT)); ym=V[a][1]+V[b][1]
            M.append(("label" if ym<0 else "back") if j<NS else "lining")
    base=(rows-1)*NT; F.append(tuple(base+i for i in range(NT))); M.append("lining")
    obj("upper",V,F,M,[[side(V[k][0],V[k][2]) for k in f] for f in F])
    shellF=[f for f,m_ in zip(F,M) if m_!="lining"]; tree=BVHTree.FromPolygons([Vector(v) for v in V],shellF)
    # midsole and outsole share one wall; the drawing colours them
    SV,SF,SM=[],[],[]
    rings=[(-.10,0,0),(-.012,0,0),(.012,.012,0),(.03,.05,0),(.034,.1,0),(.044,0,.42),(.05,0,.62),(.046,0,.85),(.036,0,.95),(.02,0,1.0),(-.06,0,1.0)]
    for off,dz,fr in rings:
        for i in range(NT):
            q=LB[i]+NB[i]*off; lo,hi=lift(q[0]),foot(LB[i][0]); z=lo+dz if fr==0 else lo+(hi-lo)*fr; SV.append((q[0],q[1],z))
    for j in range(len(rings)-1):
        for i in range(NT):
            a,b=j*NT+i,j*NT+(i+1)%NT; SF.append((a,b,b+NT,a+NT)); SM.append("sole" if SV[a][1]+SV[b][1]<0 else "soleback")
    SF.append(tuple(range(NT))[::-1]); SM.append("accent")
    obj("sole",SV,SF,SM,[[side(SV[k][0],SV[k][2]) for k in f] for f in SF])
    # raised comet: a puffed patch laid on each side, with piping round it
    star=[(151,531),(200,541),(250,552),(320,566),(380,574),(398,570),(410,556),(418,540),(424,527),(429,545),(434,564),(446,580),(468,590),(501,599),(470,604),(446,610),(431,619),(420,634),(409,652),(405,632),(402,615),(394,604),(376,597),(330,588),(250,569),(200,556),(152,545)]
    P2=[(X(a),(gy(a)-b)*K) for a,b in star]
    dense=[]
    for i,(x0,y0) in enumerate(P2):
        x1,y1=P2[(i+1)%len(P2)]; n=max(1,int(math.hypot(x1-x0,y1-y0)/.012)); dense+=[(x0+(x1-x0)*k/n,y0+(y1-y0)*k/n) for k in range(n)]
    D_=np.array(dense)
    def inside(x,y):
        c=False; j=len(P2)-1
        for i in range(len(P2)):
            (xi,yi),(xj,yj)=P2[i],P2[j]
            if (yi>y)!=(yj>y) and x<(xj-xi)*(y-yi)/(yj-yi)+xi: c=not c
            j=i
        return c
    dist=lambda x,y: float(np.min(np.hypot(D_[:,0]-x,D_[:,1]-y)))
    inner=[]
    for i,(x,y) in enumerate(dense):
        (ax,ay),(bx,by)=dense[i-1],dense[(i+1)%len(dense)]; l=math.hypot(bx-ax,by-ay) or 1; nx,ny=(by-ay)/l,-(bx-ax)/l
        for o_ in (.007,.018):
            for sg in (1,-1):
                q=(x+nx*o_*sg,y+ny*o_*sg)
                if inside(*q) and dist(*q)>o_*.9: inner.append(q)
    g=np.arange(-1.3,.2,.016)
    for x in g:
        for z in np.arange(.3,.95,.016):
            if inside(x,z) and dist(x,z)>.026: inner.append((float(x),float(z)))
    allp=[Vector(p_) for p_ in dense+inner]; m0=len(dense)
    cv,_,cf,*_=delaunay_2d_cdt(allp,[],[list(range(m0))],1,1e-6)
    for sg,m_ in ((-1,"label"),(1,"back")):
        def hit(x,z):
            h,nn,_,_=tree.ray_cast(Vector((x,sg*2,z)),Vector((0,-sg,0))); return h,nn
        VV=[]
        for p_ in cv:
            h,nn=hit(p_.x,p_.y)
            if h is None: h,nn,_,_=tree.find_nearest(Vector((p_.x,sg*.1,p_.y)))
            if nn.y*sg<0: nn=-nn
            d=dist(p_.x,p_.y); VV.append(tuple(h+nn*(.006+.024*min(1,d/.02)**.5)))
        FF=[tuple(f) if sg<0 else tuple(f)[::-1] for f in cf]
        obj("comet",VV,FF,[m_]*len(FF),[[side(cv[k].x,cv[k].y) for k in f] for f in FF])
        T,TF=[],[]; nseg=8; ring=[hit(x,z)[0] or tree.find_nearest(Vector((x,sg*.1,z)))[0] for x,z in dense]; L=len(ring)
        for i in range(L):
            t=(ring[(i+1)%L]-ring[i-1]).normalized(); side_=t.cross(Vector((0,sg,0))).normalized(); upv=side_.cross(t).normalized()
            for k in range(nseg):
                a=2*math.pi*k/nseg; T.append(tuple(ring[i]+upv*(.008*math.sin(a)+.006)+side_*.0105*math.cos(a)))
        for i in range(L):
            for k in range(nseg): TF.append((i*nseg+k,i*nseg+(k+1)%nseg,((i+1)%L)*nseg+(k+1)%nseg,((i+1)%L)*nseg+k))
        o=obj("piping",T,TF,["text"]*len(TF),[[(0,0)]*4]*len(TF))
        bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free()
    # tongue, with a woven label near the top
    tx=smooth([0,1],[.64,-.37]); tz=smooth([0,.12,.4,.7,.86,1],[.66,.71,.90,1.03,1.14,1.27]); tw=lambda t:.10+.12*st(0,.8,t)-.06*st(.93,1,t)
    def tong(t,u,off):
        dx,dz=tx(min(1,t+.01))-tx(max(0,t-.01)),tz(min(1,t+.01))-tz(max(0,t-.01)); l=math.hypot(dx,dz); nx,nz=dz/l,-dx/l
        if nz<0: nx,nz=-nx,-nz
        w=tw(t); return (tx(t)+nx*off,u*w,tz(t)+nz*off-.55*(u*w)**2)
    TV,TF,TM=[],[],[]; nu,nt=20,60
    for off in (.028,-.03):
        for j in range(nt+1):
            for i in range(nu+1):
                u=-1+2*i/nu; pinch=(1-abs(u)**6)*(1-(j/nt)**14); TV.append(tong(j/nt,u,off*max(.05,pinch)))
    nn=(nu+1)*(nt+1)
    for s_ in (0,1):
        for j in range(nt):
            for i in range(nu):
                a=s_*nn+j*(nu+1)+i; q=(a,a+1,a+nu+2,a+nu+1); TF.append(q if s_==0 else q[::-1]); TM.append("accent" if s_==0 else "lining")
    for j in range(nt): TF+=[(j*(nu+1),(j+1)*(nu+1),nn+(j+1)*(nu+1),nn+j*(nu+1)),(j*(nu+1)+nu,nn+j*(nu+1)+nu,nn+(j+1)*(nu+1)+nu,(j+1)*(nu+1)+nu)]; TM+=["accent"]*2
    for i in range(nu): a=nt*(nu+1)+i; TF.append((a,a+1,nn+a+1,nn+a)); TM.append("accent")
    o=obj("tongue",TV,TF,TM,[[(0,0)]*4]*len(TF)); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free()
    def patch(name,m_,fn,nu=20,nv=10):
        PV=[fn(i/nu,j/nv) for j in range(nv+1) for i in range(nu+1)]; PF=[(j*(nu+1)+i,j*(nu+1)+i+1,(j+1)*(nu+1)+i+1,(j+1)*(nu+1)+i) for j in range(nv) for i in range(nu)]
        return obj(name,PV,PF,[m_]*len(PF),[[((k%(nu+1))/nu,(k//(nu+1))/nv) for k in f] for f in PF])
    patch("tag","tag",lambda u,v:tong(.76+.19*v,(u*2-1)*.68,.041))
    def heel(u,v):
        y=.13-.26*u; z=.775+(.17-.05*(2*u-1)**2)*v; h=tree.ray_cast(Vector((-3,y,z)),Vector((1,0,0)))[0] or tree.find_nearest(Vector((-1.2,y,z)))[0]; return (h.x-.008,h.y,h.z)
    patch("heel","heel",heel)
    # laces: flat ribbons, crossing
    def surf(x,y):
        h=tree.ray_cast(Vector((x,y,3)),Vector((0,0,-1)))[0]; return h.z if h else top(x)
    def tongz(x):
        ts=np.linspace(0,1,80); xs=np.array([tx(t) for t in ts]); return float(np.interp(-x,-xs,[tz(t) for t in ts]))
    def lace(p0,p1,rise):
        N,Kk=28,10; C=[]
        for i in range(N+1):
            t=i/N; x=p0[0]+(p1[0]-p0[0])*t; y=p0[1]+(p1[1]-p0[1])*t
            z0=surf(p0[0],p0[1]); z1=surf(p1[0],p1[1]); arch=math.sin(math.pi*t)**.55
            z=z0*(1-t)+z1*t-.012+arch*(.05+rise); z=max(z,tongz(x)+.045+rise) if .25<t<.75 else z; C.append(Vector((x,y,z)))
        for _ in range(3): C=[C[0]]+[(C[i-1]+C[i]*2+C[i+1])/4 for i in range(1,N)]+[C[-1]]
        LV,LF,LU=[],[],[]
        for i in range(N+1):
            t=(C[min(N,i+1)]-C[max(0,i-1)]).normalized(); s_=t.cross(Vector((.35,0,1))).normalized(); u_=s_.cross(t).normalized()
            for k in range(Kk): a=2*math.pi*k/Kk; LV.append(tuple(C[i]+s_*.036*math.copysign(abs(math.cos(a))**.7,math.cos(a))+u_*.013*math.sin(a)))
        for i in range(N):
            for k in range(Kk): LF.append((i*Kk+k,i*Kk+(k+1)%Kk,(i+1)*Kk+(k+1)%Kk,(i+1)*Kk+k)); LU.append([(k/Kk,i/N*5),((k+1)/Kk,i/N*5),((k+1)/Kk,(i+1)/N*5),(k/Kk,(i+1)/N*5)])
        for r_ in (0,N): LF.append(tuple(r_*Kk+k for k in range(Kk))); LU.append([(0,0)]*Kk)
        o=obj("lace",LV,LF,["lace"]*len(LF),LU); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free()
    ex=[.5,.35,.2,.05,-.1]; ey=[.155,.175,.19,.205,.215]
    lace((ex[0],-ey[0]),(ex[0],ey[0]),0)
    for i in range(4): lace((ex[i],-ey[i]),(ex[i+1],ey[i+1]),.0); lace((ex[i],ey[i]),(ex[i+1],-ey[i+1]),.02)
    lace((ex[4],-ey[4]),(ex[4],ey[4]),.012)
    # toe perforations
    for x,ys in ((.77,(-.045,.045)),(.83,(-.09,0,.09)),(.89,(-.135,-.045,.045,.135)),(.95,(-.09,0,.09))):
        for y in ys:
            h,nn,_,_=tree.ray_cast(Vector((x,y-.015,3)),Vector((0,0,-1))); nn=nn if nn.z>0 else -nn; a=nn.cross(Vector((0,1,0))).normalized(); b=nn.cross(a)
            c_=h+nn*.0022; PV=[tuple(c_+(a*math.cos(2*math.pi*k/14)+b*math.sin(2*math.pi*k/14))*.0105) for k in range(14)]
            o=obj("hole",PV,[tuple(range(14))],["dark"],[[(0,0)]*14],False)
            if o.data.polygons[0].normal.z<0: o.data.flip_normals()


objs=[o for o in sc.objects if o.type=="MESH"]
if shape=="sneaker":
    groups=[[o.name for o in objs if o.name.split(".")[0]==n] for n in ("lace","piping","hole","comet")]
    for names in groups:
        g=[sc.objects[n] for n in names]
        bpy.ops.object.select_all(action="DESELECT")
        for o in g: o.select_set(True)
        bpy.context.view_layer.objects.active=g[0]; bpy.ops.object.join()
    objs=[o for o in sc.objects if o.type=="MESH"]
if shape=="flask":
    # contact shading: how much open sky each point sees, stored as vertex colour
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    V,F=[],[]
    for o in objs:
        k=len(V); V+=[v.co.copy() for v in o.data.vertices]; F+=[tuple(k+i for i in p.vertices) for p in o.data.polygons]
    k=len(V); V+=[Vector((x,y,0)) for x,y in ((-3,-3),(3,-3),(3,3),(-3,3))]; F.append((k,k+1,k+2,k+3))
    tree=BVHTree.FromPolygons(V,F); NR=72; REACH=.42; ga=math.pi*(3-5**.5)
    dirs=[(math.sqrt((i+.5)/NR)*math.cos(i*ga),math.sqrt((i+.5)/NR)*math.sin(i*ga),math.sqrt(1-(i+.5)/NR)) for i in range(NR)]
    for o in objs:
        at=o.data.color_attributes.new("ao","FLOAT_COLOR","POINT"); o.data.color_attributes.active_color=at
        for v in o.data.vertices:
            n=v.normal; t=n.orthogonal().normalized(); b=n.cross(t); p=v.co+n*.0025; s_=0
            for x,y,z in dirs:
                h=tree.ray_cast(p,t*x+b*y+n*z,REACH)
                s_+=1 if h[0] is None else (h[3]/REACH)**.7
            a=max(.12,s_/NR)**1.25; at.data[v.index].color=(a,a,a,1)
for o in objs: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=f"{out}/{shape}.glb",export_format="GLB",use_selection=True,export_yup=True,export_apply=True,export_animations=False,**({"export_vertex_color":"ACTIVE"} if shape=="flask" else {}))
print("TRIS",shape,sum(len(p.vertices)-2 for o in objs for p in o.data.polygons))

# Bake the soft contact shadow with Cycles
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.mesh.primitive_plane_add(size=5); pl=bpy.context.object
m=bpy.data.materials.new("ground"); m.use_nodes=True; pl.data.materials.append(m)
img=bpy.data.images.new("ao",512,512); t=m.node_tree.nodes.new("ShaderNodeTexImage"); t.image=img; m.node_tree.nodes.active=t
w=bpy.data.worlds.new("w"); sc.world=w; w.light_settings.distance=1.6
sc.render.engine="CYCLES"; sc.cycles.samples=192; sc.render.bake.margin=0
bpy.ops.object.bake(type="AO")
img.filepath_raw=f"{out}/{shape}-shadow.png"; img.file_format="PNG"; img.save()
