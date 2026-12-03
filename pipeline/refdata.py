"""Hand-compiled reference tables. Each table names its source; review yearly."""

# Ski areas (name, lat, lon). Approximate base-area coordinates.
# LOCAL_HILLS are smaller areas (roughly < 1,500 ft vertical or day-trip hills):
# they earn at most 60% of the skiing score; destination resorts earn full credit.
SKI = [
 ("Vail, CO",39.606,-106.355),("Breckenridge, CO",39.480,-106.067),("Keystone, CO",39.605,-105.954),("Copper Mountain, CO",39.502,-106.151),
 ("Winter Park, CO",39.886,-105.763),("Aspen Snowmass, CO",39.209,-106.950),("Steamboat, CO",40.457,-106.805),("Telluride, CO",37.937,-107.812),
 ("Crested Butte, CO",38.899,-106.965),("Arapahoe Basin, CO",39.642,-105.872),("Eldora, CO",39.937,-105.583),("Wolf Creek, CO",37.472,-106.793),
 ("Park City, UT",40.651,-111.508),("Deer Valley, UT",40.637,-111.478),("Alta/Snowbird, UT",40.583,-111.646),("Brighton/Solitude, UT",40.598,-111.583),
 ("Snowbasin, UT",41.216,-111.857),("Powder Mountain, UT",41.379,-111.781),("Brian Head, UT",37.702,-112.850),
 ("Jackson Hole, WY",43.587,-110.828),("Grand Targhee, WY",43.790,-110.958),("Big Sky, MT",45.284,-111.401),("Whitefish, MT",48.483,-114.350),
 ("Bridger Bowl, MT",45.817,-110.897),("Sun Valley, ID",43.682,-114.403),("Schweitzer, ID",48.368,-116.623),("Tamarack, ID",44.671,-116.123),("Bogus Basin, ID",43.764,-116.103),
 ("Taos, NM",36.596,-105.454),("Ski Santa Fe, NM",35.796,-105.804),("Arizona Snowbowl, AZ",35.331,-111.711),
 ("Palisades Tahoe, CA",39.197,-120.235),("Northstar, CA",39.274,-120.121),("Heavenly, CA",38.935,-119.940),("Kirkwood, CA",38.685,-120.065),
 ("Mammoth Mountain, CA",37.651,-119.027),("Big Bear, CA",34.236,-116.889),("Mt. Rose, NV",39.315,-119.885),("Lee Canyon, NV",36.304,-115.679),
 ("Mt. Bachelor, OR",43.979,-121.688),("Mt. Hood Meadows, OR",45.331,-121.665),("Timberline, OR",45.331,-121.711),
 ("Crystal Mountain, WA",46.935,-121.475),("Stevens Pass, WA",47.745,-121.089),("Snoqualmie Pass, WA",47.424,-121.414),("Mt. Baker, WA",48.857,-121.665),("49 Degrees North, WA",48.302,-117.563),
 ("Alyeska, AK",60.970,-149.098),
 ("Stowe, VT",44.530,-72.781),("Killington, VT",43.626,-72.797),("Sugarbush, VT",44.136,-72.894),("Jay Peak, VT",44.938,-72.505),("Okemo, VT",43.401,-72.717),
 ("Stratton, VT",43.113,-72.908),("Mount Snow, VT",42.960,-72.920),("Smugglers' Notch, VT",44.588,-72.790),
 ("Loon, NH",44.036,-71.621),("Cannon, NH",44.156,-71.698),("Bretton Woods, NH",44.258,-71.441),("Waterville Valley, NH",43.965,-71.528),
 ("Sunday River, ME",44.473,-70.856),("Sugarloaf, ME",45.031,-70.313),
 ("Whiteface, NY",44.366,-73.903),("Gore, NY",43.672,-74.006),("Hunter, NY",42.203,-74.230),("Windham, NY",42.296,-74.257),("Holiday Valley, NY",42.264,-78.670),
 ("Jiminy Peak, MA",42.556,-73.292),("Camelback, PA",41.051,-75.356),("Blue Mountain, PA",40.810,-75.513),("Seven Springs, PA",40.023,-79.297),
 ("Snowshoe, WV",38.410,-79.994),("Wintergreen, VA",37.927,-78.940),("Beech Mountain, NC",36.188,-81.877),("Sugar Mountain, NC",36.130,-81.865),
 ("Boyne Mountain, MI",45.164,-84.931),("Crystal Mountain, MI",44.519,-85.993),("Lutsen, MN",47.663,-90.718),("Granite Peak, WI",44.932,-89.682),
 ("Lake Tahoe Diamond Peak, NV",39.254,-119.920),
]

# Long-term capital gains: state treatment beyond ordinary rates. Tax Foundation
# state capital gains notes (2025-26) and state revenue departments.
# Value: ('excl', fraction excluded) | ('flat', rate%) | ('none',)
CG_RULE = {
 "AZ":("excl",0.25),"AR":("excl",0.50),"ND":("excl",0.40),"NM":("excl",0.40),"SC":("excl",0.44),
 "VT":("excl",0.40),"WI":("excl",0.30),"MT":("flat",4.1),"HI":("flat",7.25),
 "MA":("flat",9.0),   # 5% + 4% millionaire surtax at the top
 "WA":("flat",9.9),   # 7% over ~$278k, +2.9% over $1M (2025 law)
 "NH":("none",),
}

# State estate / inheritance taxes for deaths in 2026 (approximate).
# (exemption $, top rate %, kind). Sources: Tax Foundation "Estate and Inheritance
# Taxes by State" (2025-26); state statutes. Heirs assumed to be children.
ESTATE = {
 "CT":(15_000_000,12,"estate"),"DC":(4_900_000,16,"estate"),"HI":(5_490_000,20,"estate"),"IL":(4_000_000,16,"estate"),
 "ME":(7_000_000,12,"estate"),"MD":(5_000_000,16,"estate"),"MA":(2_000_000,16,"estate"),"MN":(3_000_000,16,"estate"),
 "NY":(7_350_000,16,"cliff"),"OR":(1_000_000,16,"estate"),"RI":(1_830_000,16,"estate"),"VT":(5_000_000,16,"estate"),
 "WA":(3_000_000,35,"estate"),
 "PA":(0,4.5,"inheritance"),"NE":(100_000,1,"inheritance"),
}

# Local income taxes (approximate flat rate on income). Keys: (state, county) or
# (state, county, city). 'yonkers' is % of state tax. 'pdx' = Portland-area
# progressive surcharges. Sources: Tax Foundation local income tax brief; city sites.
LOCAL = [
 # NYC (5 counties)
 *[(("NY",c),{"name":"New York City","rate":3.876}) for c in ["New York County","Kings County","Queens County","Bronx County","Richmond County"]],
 (("NY",None,"Yonkers"),{"name":"Yonkers","pct_of_state":16.75}),
 (("PA","Philadelphia County"),{"name":"Philadelphia","rate":3.74}),
 (("PA",None,"Pittsburgh"),{"name":"Pittsburgh","rate":3.0}),
 (("PA",None,None),{"name":"PA local earned income tax (typical)","rate":1.0}),
 (("MD","Baltimore city"),{"name":"Baltimore City","rate":3.2}),
 (("MD",None,None),{"name":"Maryland county tax (typical)","rate":3.0}),
 (("OH",None,"Columbus"),{"name":"Columbus","rate":2.5}),(("OH",None,"Cleveland"),{"name":"Cleveland","rate":2.5}),
 (("OH",None,"Cincinnati"),{"name":"Cincinnati","rate":1.8}),(("OH",None,"Toledo"),{"name":"Toledo","rate":2.75}),
 (("OH",None,None),{"name":"Ohio municipal tax (typical)","rate":2.0}),
 (("MI",None,"Detroit"),{"name":"Detroit","rate":2.4}),(("MI",None,"Grand Rapids"),{"name":"Grand Rapids","rate":1.5}),
 (("KY","Jefferson County"),{"name":"Louisville Metro","rate":2.2}),(("KY","Fayette County"),{"name":"Lexington-Fayette","rate":2.25}),
 (("KY",None,None),{"name":"Kentucky occupational tax (typical)","rate":1.0}),
 (("IN","Marion County"),{"name":"Marion County","rate":2.02}),(("IN",None,None),{"name":"Indiana county tax (typical)","rate":1.5}),
 (("MO",None,"Kansas City"),{"name":"Kansas City","rate":1.0}),(("MO","St. Louis city"),{"name":"St. Louis City","rate":1.0}),
 (("OR","Multnomah County"),{"name":"Multnomah PFA + Metro SHS","pdx":"mult"}),
 (("OR","Washington County"),{"name":"Metro SHS","pdx":"metro"}),(("OR","Clackamas County"),{"name":"Metro SHS","pdx":"metro"}),
 (("DE",None,"Wilmington"),{"name":"Wilmington","rate":1.25}),
 (("AL",None,"Birmingham"),{"name":"Birmingham","rate":1.0}),
]

# Anchor cities a visitor can choose (name, lat, lon, main airport FAA code)
ANCHORS = [
 ("New York (Midtown)",40.754,-73.984,"LGA"),("Boston",42.356,-71.057,"BOS"),("Philadelphia",39.952,-75.165,"PHL"),("Washington, DC",38.900,-77.036,"DCA"),
 ("Baltimore",39.290,-76.612,"BWI"),("Pittsburgh",40.441,-79.996,"PIT"),("Atlanta",33.749,-84.388,"ATL"),("Charlotte",35.227,-80.843,"CLT"),
 ("Raleigh-Durham",35.780,-78.639,"RDU"),("Nashville",36.163,-86.781,"BNA"),("Miami",25.774,-80.193,"MIA"),("Tampa",27.951,-82.457,"TPA"),
 ("Orlando",28.538,-81.379,"MCO"),("Chicago",41.882,-87.628,"ORD"),("Detroit",42.331,-83.046,"DTW"),("Minneapolis",44.978,-93.265,"MSP"),
 ("St. Louis",38.627,-90.199,"STL"),("Kansas City",39.100,-94.578,"MCI"),("Columbus",39.961,-82.999,"CMH"),("Cleveland",41.499,-81.694,"CLE"),
 ("Indianapolis",39.768,-86.158,"IND"),("Milwaukee",43.039,-87.906,"MKE"),("Dallas",32.777,-96.797,"DFW"),("Houston",29.760,-95.370,"IAH"),
 ("Austin",30.267,-97.743,"AUS"),("San Antonio",29.424,-98.494,"SAT"),("New Orleans",29.951,-90.072,"MSY"),("Denver",39.739,-104.990,"DEN"),
 ("Salt Lake City",40.761,-111.891,"SLC"),("Phoenix",33.448,-112.074,"PHX"),("Las Vegas",36.170,-115.140,"LAS"),("Los Angeles",34.052,-118.244,"LAX"),
 ("San Diego",32.716,-117.161,"SAN"),("San Francisco",37.775,-122.419,"SFO"),("Sacramento",38.582,-121.494,"SMF"),("Portland, OR",45.515,-122.679,"PDX"),
 ("Seattle",47.606,-122.332,"SEA"),("Honolulu",21.307,-157.858,"HNL"),("Anchorage",61.218,-149.900,"ANC"),
]

LOCAL_HILLS = {"Lee Canyon, NV","Big Bear, CA","Brian Head, UT","Arizona Snowbowl, AZ","Ski Santa Fe, NM","Bogus Basin, ID","Tamarack, ID",
 "Eldora, CO","Granite Peak, WI","Camelback, PA","Blue Mountain, PA","Seven Springs, PA","Wintergreen, VA","Beech Mountain, NC",
 "Sugar Mountain, NC","Holiday Valley, NY","Jiminy Peak, MA","Boyne Mountain, MI","Crystal Mountain, MI","Lutsen, MN",
 "49 Degrees North, WA","Snoqualmie Pass, WA","Lake Tahoe Diamond Peak, NV","Hunter, NY","Windham, NY"}
