import json
from shapely.geometry import shape, LineString
from shapely.ops import unary_union, polygonize
K=111.3*111.3*0.99
L=lambda p: json.load(open(p,encoding='utf-8'))
d=L('barangays-ph.geojson')
il=[f for f in d['features'] if str(f['properties'].get('psgc_code','')).startswith('10309')]
huc=[f for f in L('huc.geojson')['features'] if f['properties']['psgc_code']=='1030900000'][0]
hucg=shape(huc['geometry'])
o=L('osm-city.json')['elements'][0]
ways=[LineString([(p['lon'],p['lat']) for p in m['geometry']]) for m in o['members'] if m['type']=='way' and m['role'] in ('outer','')]
print('roles',set(m['role'] for m in o['members']),'ways',len(ways))
polys=list(polygonize(unary_union(ways)))
print('osm polys',len(polys),[round(p.area*K,1) for p in polys],[len(p.exterior.coords) for p in polys])
osmc=unary_union(polys)
g=[(f['properties']['psgc_code'],f['properties']['psgc_name'],shape(f['geometry'])) for f in il]
for c,n,s in g: print(c,n,len(s.exterior.coords),round(s.area*K,1),'km2','valid' if s.is_valid else 'INVALID')
u=unary_union([s for _,_,s in g])
print('union',round(u.area*K,1),'osm',round(osmc.area*K,1),'namria huc',round(hucg.area*K,1))
print('gap osm-not-covered',round(osmc.difference(u).area*K,2),'brgy outside osm',round(u.difference(osmc).area*K,2))
n=0
for i in range(len(g)):
    for j in range(i+1,len(g)):
        a=g[i][2].intersection(g[j][2]).area*K
        if a>0.05: n+=1; print('overlap',g[i][1],g[j][1],round(a,2))
print('overlap pairs',n)
