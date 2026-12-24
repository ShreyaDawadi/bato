"""The small words of a question, in English, Nepali and Nepali in Latin letters."""
from app.nlp.names import clean

BEFORE_START = {"from"}
BEFORE_END = {"to", "towards", "toward", "till", "until", "reach", "reaching"}
BEFORE_HERE = {"at", "in", "near"}
BEFORE_ABOUT = {"through", "via", "pass", "passes", "passing", "serve", "serves", "serving"}
AFTER_START = set(str.split("bata baata batta dekhi dekhin बाट देखि"))
AFTER_END = set(str.split("samma samm sama samaa tira सम्म तिर"))
AFTER_HERE = set(str.split("ma maa मा"))
AFTER_ABOUT = set(str.split("hudai hudei hundai bhaera bhayera हुँदै हुदै भएर"))
AM = set(str.split("chu chhu xu छु छौं छौँ"))
GO = set(str.split(
    "jane jaane jana jaana janu jaanu jaan janchu janxu jancha janxa janchha janchhu jaancha jaanchu jaanchha "
    "janey pugna pugne pugnu pugcha pugchha pugxa pugchu "
    "जाने जान जानु जाना जान्छ जान्छु जाँदै जानुछ जानुपर्छ पुग्न पुग्ने पुग्नु पुग्छ"
))
# A question with one of these and "at Kalanki" is about the buses there, unless
# the person is there or wants to go somewhere.
BUS = set(str.split("bus buses microbus micro minibus tempo vehicle route routes gadi gaadi बस गाडी माइक्रो माइक्रोबस टेम्पो रुट"))
TRAVEL = AM | GO | set(str.split("i im we go goes going get gets getting reach reaching want wants need needs to"))
OTHER = AM | GO | BUS | set(str.split(
    "a an the i im id ive we you he she they it its my our me us am is are was be been do does did can could will "
    "would should shall may must have has had how what which where when who whats wheres "
    "go goes going get gets getting take takes taking catch board ride use travel come comes leave leaves "
    "want wants need needs like love trying try plan planning "
    "bus buses microbus micro minibus tempo vehicle transport public route routes way path journey trip direction "
    "directions best fastest quickest cheapest easiest fast quick cheap easy good right next "
    "please pls plz kindly tell show find give help let know say thanks thank hello hi hey namaste ok okay "
    "for of on by with and or then now today tomorrow so but if there here this that any some "
    "much many fare cost price ticket time long far minutes hours bhada भाडा समय "
    "currently located standing live staying am pm bato "
    "malai mero hamro hami hamilai lai ko ki ka le ra ani ho hoina cha chha xa chan chhan thiyo hola "
    "kun kasari kaha kahaa kata kati kahile ke gadi gaadi basma "
    "parcha parchha parxa parne paryo paro garna garne garnu garera chadhne chadne chadnu chadhnu chadera "
    "aune aaune aauncha aaucha aucha auncha aauchha auchha aunchha aaunchha aauxa auxa "
    "chalcha chalchha chalxa chalne rokcha rokchha rokincha rokinchha rokxa rokne roknu "
    "come comes coming run runs running available list all milcha milchha milxa sakincha sakinchha sakchu sakinxa painchha paincha paucha "
    "bhannus bhana bhannuhos dinus dinuhos khojdai khojnus chahanchu chahanchhu chahinchha chahincha chaincha "
    "chaiyo man lagyo bhai dai didi hajur aba aaja bholi yaha yahabata "
    "म मलाई मेरो हामी हामीलाई हाम्रो को का की ले लाई र अनि हो छ छन् छैन होला थियो "
    "कुन कसरी कहाँ कहां कता कति कहिले के बस गाडी माइक्रो माइक्रोबस टेम्पो रुट बाटो "
    "पर्छ पर्ने पर्यो पर्‍यो गर्न गर्ने गरेर चढ्ने चढ्नु चढ्नुपर्छ चढेर आउने आउँछ आउँछन् आउछ चल्छ चल्छन् चल्ने रोक्छ रोकिन्छ रोक्ने मिल्छ सकिन्छ पाइन्छ "
    "भन्नुस् भन्नुहोस् दिनुस् दिनुहोस् चाहन्छु चाहिन्छ चाहियो मन लाग्यो कृपया नमस्ते हजुर अब आज भोलि यहाँ बताउनुहोस् खोज्नुहोस्"
))
OTHER = {clean(word) for word in OTHER}
CUES = (
    BEFORE_START | BEFORE_END | BEFORE_HERE | BEFORE_ABOUT | AFTER_START | AFTER_END | AFTER_HERE | AFTER_ABOUT
)

# Endings that people write without a space: कलंकीबाट, kalankibata.
ENDINGS = ("बाट", "देखि", "सम्म", "तिर", "लाई", "को", "मा", "bata", "baata", "dekhi", "samma")
