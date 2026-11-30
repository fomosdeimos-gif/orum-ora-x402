import assert from 'node:assert/strict';
import fs from 'node:fs';
import { conferirBlocos } from '../kit/blocos.mjs';

// Valores lidos a 19/10/2026 em blockstream.info e mempool.space (públicos).
const BLOCOS = {
  972115: { id: '0000000000000000000046931113f06e323bb12cfb74ade544cac844df0523c5', merkle_root: 'fc1f7a070be781a2e50ec075203c6a48dbd0e9a5d44737b1a86faf29ba8d3dee', timestamp: 1792393108 },
  972151: { id: '000000000000000000016dd0c2a998c75bfd8a61120d842f64f87753671db5db', merkle_root: '620394876030288eeb94303364541eb6f5ec3ac8cc4980c248458efb14febd82', timestamp: 1792416143 },
  972155: { id: '000000000000000000002b01d09dbee0a115f4e22374fd9b8862edc7e89df4de', merkle_root: '389191322d961795e8d2ef9b0c039ad1e8dde7ae91b6c72e87b740e1dbc3ff13', timestamp: 1792416998 },
  // lido a 20/10/2026 em blockstream.info e mempool.space (iguais nas duas)
  972195: { id: '00000000000000000001389393772fa88ecff4d3337a25a27c14d0f73d03142b', merkle_root: '256fbf81020970f83d53f2b9f6ae801f89a76fd9e6d9c087acf99292691223ad', timestamp: 1792436861 },
  // camada 2 da raiz, lido a 20/10/2026 em blockstream.info e mempool.space (iguais nas duas)
  972280: { id: '00000000000000000000c949594dcb1461a22989276eb416fd98c87612980131', merkle_root: '8eaa08292167f3e968fab3c8b6bd61a49723e5ea22061c9edc037fae993a096b', timestamp: 1792480671 },
  972285: { id: '00000000000000000001eb9dc3d53c485b2a0167a77c7bf499e8f7fb6abba6ca', merkle_root: '522b721ef2519fc354d17809865a6a5973bfd4d5f811cca55d5a7deaf8135b55', timestamp: 1792481245 },
  972300: { id: '00000000000000000001d7ede178227454eb3e19f2fcdf98a3bea869f245e617', merkle_root: '8dcabd691e22d7bd41b950ca7ebe34ea33b555c0dcb1e1686fc1bf28584a61d3', timestamp: 1792487646 },
  // Lidos a 26/10/2026 em blockstream.info e mempool.space (as duas fontes concordam): blocos das camadas 9 e 10 da raiz.
  973223: { id: '000000000000000000010c4c42514fb8c0aeaa2f2cfff343ea8cdffb28a81980', merkle_root: 'a9d346e5bff1ff5a5bf2c488eed81625b47e4e1eb32946205d4f2950e2199f8b', timestamp: 1793008228 },
  973225: { id: '000000000000000000019b9084d244069880afdc08e343d047efd5a9eb263aee', merkle_root: 'f9d46fdb0b67764808898108063dad32c5ff3c921a552dcae79aa82c6bf90f43', timestamp: 1793010123 },
  // Lidos a 27/10/2026 em blockstream.info e mempool.space (as duas fontes concordam): blocos das camadas 11 e 12 da raiz.
  973289: { id: '00000000000000000000b308cb6c909b3f07101aee206dcac0ac4559f12f0dcd', merkle_root: '7bad59cf954b310d712fa9fe378a98b9fce44822cf58caabb401522aed429b39', timestamp: 1793048303 },
  973290: { id: '00000000000000000000bc496f8c5ba389238703ac8a37e9d4dd8599bda84c6a', merkle_root: 'babf514ae8e1bc6952fc0759771a7025d3bfd7945983cb1d27c957b882852c70', timestamp: 1793048683 },
  973294: { id: '000000000000000000016bf2a1c9edfec9df5de9c42bf933b6b279093629cb96', merkle_root: 'd6d7ebc9e32fbb64c165e2975e85db83c08c9fba0fc643fef6f582d795b956b6', timestamp: 1793049370 },
  // Lidos a 27/10/2026 em blockstream.info e mempool.space (as duas fontes concordam): blocos da camada 13 da raiz.
  973405: { id: '000000000000000000016b531642c88ca93f5e738a006ae7fe57e1e0b1c585ff', merkle_root: 'cd6ef034676ddb868b4068b91be26ec0680cc21bed68735162319d3fe5ec56bb', timestamp: 1793108866 },
  973414: { id: '0000000000000000000016af3ec01142486cfa237730bdc636e020dbc58f9191', merkle_root: 'd1f1073ba42b59b5ee916d54e5c72741cf9c0a15d172cf3c0462d2c43ab5d29e', timestamp: 1793114052 },
  973423: { id: '00000000000000000001dbc40e0eedd2f0dd80d6c69d048957305b27b4e95d55', merkle_root: '585a9f6411812ce9ba12d3d3c52d2184f9f5d380ee36e83c808db96f01385a2c', timestamp: 1793118244 },
  // Lidos a 31/10/2026 em blockstream.info e mempool.space (as duas fontes concordam): blocos da camada 14 da raiz.
  973675: { id: '0000000000000000000161813df7e2ded4147ec6f1958682f26ccccca5403c2a', merkle_root: 'bb0604006b7e5a0951d6f9c031b1a63dd67ac3359f9f018e56d37f7604192abd', timestamp: 1793268339 },
  973676: { id: '00000000000000000000c65263f2fdb8fb98257c13095450c377a7ca389c277c', merkle_root: '4a6543a701946edc7ea423a6c8655f4e1236e148d9e7e749da9b5ea71ebbf1f8', timestamp: 1793268212 },
  973699: { id: '000000000000000000014d97ed23ee35ac6a9073a8d81f5ce23960280931f371', merkle_root: '2581ad5ffbdc3fde9c32067b1a20c645edd0883a3a8d48523c01505ac9d91118', timestamp: 1793284074 },
  // Lidos a 31/10/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco da camada 15 da raiz.
  973948: { id: '000000000000000000009a9788cfb3839541555234ee54dd61acec05d4018bd5', merkle_root: '2a74ed7cdf4f8995623ab79cda267c12144104c3b542314d5582045f2693c407', timestamp: 1793432868 },
  // Lidos a 01/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco da camada 16 da raiz.
  974024: { id: '00000000000000000001cb03a210c17493242bdb4e076c7fc006c4f7a9bc3318', merkle_root: 'c6fdf138a138a06f2d6b9e934373fa7807b30a5dad9a5a8f8e74e66ca7250d0e', timestamp: 1793479769 },
  // Lido a 01/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco da finney para a camada 16.
  974047: { id: '00000000000000000001a14e879ad2930637e12a80013e7f311b6a7d1003ec50', merkle_root: '49c3eac26fc45f6a772482863eee7037c831606a97781aed6fe450563227a42f', timestamp: 1793493761 },
  // Lido a 01/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco da camada 17 da raiz.
  974107: { id: '0000000000000000000153c5328a52bbef4d4983284ca8afe746bb7733a13dfe', merkle_root: '737b764d75450fc1ab3b0bce93c54d9feb21e65deb5f4d0ce6b7d637e5fa56ea', timestamp: 1793523051 },
  // Lido a 01/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco da camada 18 da raiz.
  974120: { id: '000000000000000000017e5023e68eada5c58844f8f787d68c5a279f31311231', merkle_root: 'edcc20b1198ff7021b9d3adc0e8a0c0e8873395626e343afe3c76bbb5f5e9444', timestamp: 1793531941 },
  // Lido a 01/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco da camada 19 da raiz.
  974134: { id: '000000000000000000006608e30a841e01ab0e22cf40f9d7e57c845e4b4d79e9', merkle_root: 'e953482b197143773e5cd978841a6aaaa9d61eefd4688c1b31d12a44b30f8898', timestamp: 1793542910 },
  // Lido a 01/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco da camada 20 da raiz.
  974139: { id: '000000000000000000004a0fe6e115c1dd2efbe70140f19d8feaaf51682ad4d9', merkle_root: '444da72e1f98978ad4f63f940e42ea700a56feea996f09bd7659fe5b749f0da3', timestamp: 1793546614 },
  // Lido a 01/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco da camada 21 da raiz.
  // Lido a 01/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco da camada 22 da raiz.
  // Lido a 02/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco 974194 (camadas 23 e 24 da raiz).
  974194: { id: '00000000000000000000b6ac3dab32b1422a4f5c1480e32df4f914ab7c64e756', merkle_root: 'c3e319e3d10c9333e761dfcff9c0a5110565c2d5696df5750b107598578fb481', timestamp: 1793579964 },
  // Lido a 02/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco 974195 (camadas 25 da raiz).
  974195: { id: '000000000000000000018381436f5efccc2f0cb8ca87c58e081b6217b1463bbe', merkle_root: '3f33892c33decde2afd972ba4ab36da565d5999c56bbfd2278cd284491fa6969', timestamp: 1793580831 },
  // Lido a 02/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco 974230 (camada 26 da raiz).
  974230: { id: '000000000000000000003a5f85981806a7f5352c6a7f35f16e3d90a1a3008bca', merkle_root: '1b239ab0a9a61be69e1ba5741e21001213da207d97820e0610c4697c50ffdd60', timestamp: 1793605842 },
  // Lido a 02/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco 974236 (camada 27 da raiz).
  974236: { id: '000000000000000000007986b2f2c94d1470c99dab8e01ea1265294f7e8dd9bf', merkle_root: '991820b064fcc2e0f6a9827616a3a2aeb6dacd23404a205d082d7131393537bb', timestamp: 1793611236 },
  // Lido a 02/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco 974245 (camada 28 da raiz).
  // Lido a 02/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): blocos 974255 e 974257 (camada 29 da raiz).
  // Lido a 03/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): bloco 974372 (camada 30 da raiz).
  974372: { id: '00000000000000000001d704f53d346b433e831a3b3181807faa45639709ea1b', merkle_root: 'fa96e6056bd93c20496be688a5d901749e9eb4f3d7492293cffd572775a68f4e', timestamp: 1793694644 },
  // Lido a 07/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): blocos 974918 e 974919 (camada 31 da raiz).
  974918: { id: '00000000000000000000bd7457dcd1988dd9f56e2668bc47493d114d81c485fb', merkle_root: '52fa2e97beda8e8ad997ad3fb5fca468a7765e1beeec7c8d172e6129162ed4ff', timestamp: 1794046604 },
  974919: { id: '0000000000000000000037ab3f037871b708ad9fb6e4f260c98003ea02ef7332', merkle_root: '0542264873e35eb2282e5b4630e9f40e064cdc5f89cc7130aeac1f4a273f2242', timestamp: 1794046851 },
  974255: { id: '00000000000000000001c0d7f11ebd2e048729f34c254db842d4cf0cf42f6dee', merkle_root: '77029ccf424d4240077d1fec9c4b0c99a24d1a4a4878f65de92533f27b42797a', timestamp: 1793622834 },
  974257: { id: '000000000000000000016111a1a186aa1c07d83d16e2bc6d029e4db0ba850e1b', merkle_root: '1a839a63484c9b5b397a6eef54e87dcdf4c410c505be8faf36b04cecfb6ed3ac', timestamp: 1793623618 },
  974245: { id: '00000000000000000000d6ca93c32805774847dccf88537500f9365534cdfe98', merkle_root: '398257e9e46474382096cef025815bfe9c4f56e3517cdfc643681c8cf635c05e', timestamp: 1793616178 },
  974176: { id: '00000000000000000001e50d6be086a438cf1eff2c9fe5a92a5b925b813f76ec', merkle_root: '00efa59f20610f2280ed47ffe0b4b60f2cf3b0b63b012ab13b6c6684b0b29e47', timestamp: 1793566416 },
  // Lido a 08/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): blocos 974389 (camada 30, finney) e 974947 (camada 31, finney).
  974389: { id: '000000000000000000002bdf2a47d111c52dac516696a7e11bd6f077d6a8433c', merkle_root: '951d10e3a5f0fa626adf26c1ffc468c4bc2e7bdf4c121652a5ed75e2566aad5a', timestamp: 1793711028 },
  974947: { id: '000000000000000000004fe271a5eb9efee5b4b869bcdd2d5413f567fc8a025e', merkle_root: '62ab1472e39b4de904b525d48897aab2e8e19b6872e9cbb9a5b7f3c130fe8a3e', timestamp: 1794065885 },
  // Lido a 10/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): blocos 975215 (camada 32, alice) e 975226 (camada 32, bob e finney).
  975215: { id: '000000000000000000005eb8d2a7e68765402f8a8914348f9f49b6e33ee4f4ec', merkle_root: 'af1c9e50bd7128c376528140f664d69cf44ae6dd33694e2ff241ca651d02f48a', timestamp: 1794256247 },
  975226: { id: '00000000000000000000086127e8a8d353964b72502503e189c3d450dfad023b', merkle_root: 'cdd13cbeb0a7a802e34e5c4d4fa0c1dd98bd0e4d531d236d9622db727721608d', timestamp: 1794269207 },
  // Lido a 10/11/2026 12:36 UTC em blockstream.info e mempool.space (as duas fontes concordam): bloco 975294 (camada 33, bob).
  975294: { id: '000000000000000000018c354babc898a563db6cfa67d9b09cccd351fd7357f0', merkle_root: 'cc2075e41b659ee3417b37abda83ab80227ce651aec26adc47816c01021890c3', timestamp: 1794310274 },
  // Lido a 11/11/2026 em blockstream.info e mempool.space (as duas fontes concordam): blocos 975298 (camada 33, alice) e 975310 (camada 33, finney).
  // Lido a 11/11/2026 19:50 UTC em blockstream.info e mempool.space (as duas fontes concordam): bloco 975462 (camada 34, bob).
  975462: { id: '00000000000000000000c8372e1626ff54e8d992e348103dec0af031af1ce4b2', merkle_root: '18f700d0d70909165cd2ef601b90579809606da7d24bc8928fcbb3bbb2ad5446', timestamp: 1794420529 },
  // Lido a 13/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): blocos 975464 (camada 34, finney) e 975469 (camada 34, alice).
  975464: { id: '0000000000000000000138036994e1733914b51591f3ad91a8e6b3d349fa7dec', merkle_root: '61ae4160cf788bb0c22be094973631e684a887cb63bf258d9a2d02603f3b1910', timestamp: 1794421921 },
  975469: { id: '000000000000000000010334386c4356e317f2128606b51bba9219760fdb9923', merkle_root: '49987979ec910f773e7e8a2c5e042f34ae58dfd7dce8c11aac5eec40c575e6ca', timestamp: 1794426964 },
  // Lido a 12/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): blocos 975532 (camada 35, alice e bob) e 975540 (camada 35, finney).
  975532: { id: '00000000000000000000711295d305a336164cbcebd0eebea335ca6e517e8e73', merkle_root: '63e813878a1543ab7dcaaa1900f26bdece5a00265fa5d45d33c66e376363fa6c', timestamp: 1794471987 },
  975540: { id: '00000000000000000000f615cc4e624b19050b5a9f7662aa6ec83d659e716e04', merkle_root: '939610b66a1ecce2d00cc0b15bbde5aa97704c27751fcec5dac84fc7c0251543', timestamp: 1794481219 },
  // Lido a 13/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): blocos 975641 (camada 36, alice) e 975643 (camada 36, bob).
  975641: { id: '000000000000000000010ab91c60fe6a20cd15ff469d51008195057c96bcc741', merkle_root: '94805ffe7ff3de63a387ba89e3f8ee36b6caa59106c31bb822c110151ef18b50', timestamp: 1794554727 },
  975643: { id: '00000000000000000001a7a4dcb23d3f94a7b83576bab25f79e06470b4141446', merkle_root: '2efe06ef892a93b01db3c251996500ac128120886e818a4a09077df27f48775a', timestamp: 1794555480 },
  // Lido a 13/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): blocos 975645 (camada 37, finney) e 975648 (camada 37, alice e bob).
  975645: { id: '000000000000000000002eea021204866831c80fa90caa5191d7fd754ceab66e', merkle_root: '884a68421a1763fb9fb89a9aaecc27aa145adaca707f375b629cab45654f2096', timestamp: 1794556561 },
  975648: { id: '00000000000000000000275a03242710d9b72f0811c2c60dbf12627fe6f852cc', merkle_root: '1a2622f42339d80dcf140d5d059ecfd50ea016cde5c590c43a630949e800867f', timestamp: 1794558232 },
  975298: { id: '00000000000000000001643ecb7bb132b0da9c347e7664709609fd74e2bcc2b8', merkle_root: 'ebed25c50b6be39c0151094fe00cedab8e455c5e94c549da7ceaac543c93801a', timestamp: 1794311525 },
  975310: { id: '000000000000000000002bb5346e47b07065b680a57716ac9daafd085b655e94', merkle_root: '7b894d8b57bcee44609832d791ad2e9de384f93f837e131375243be440392402', timestamp: 1794322487 },
  974170: { id: '00000000000000000000f78ac28442b90ea9c308a0d593d850d6ac469ebe5b3c', merkle_root: 'ee22de7fcb31bf668f4c9dbffb0ff9c1832002dadd71c67e3207714344166115', timestamp: 1793564366 },
  // Lido a 14/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): blocos 975709 (camada 38, alice), 975712 (camada 38, bob) e 975715 (camada 38, finney).
  975709: { id: '00000000000000000001035cd293f4a5f3c5a0afa581945b7fb69d25ff32df96', merkle_root: '0f4f471006892049ff4b0a6aef0c4def95952807c07972793e80de76be374065', timestamp: 1794601950 },
  975712: { id: '000000000000000000017a1d11d964a264a8df91ff26a0647c518cff00cee9d9', merkle_root: '897890472d7a35b052ee2f088e7c1eb94129b6f2e45e2237f59f54f1da543378', timestamp: 1794603438 },
  975715: { id: '00000000000000000000d040ec974c6ba09f2601c290beecd3d9db6947e53301', merkle_root: 'f82b63c67815b5a13971ff0bb073a4dabf5b86d79672bdfcf3125307b32eb96a', timestamp: 1794605399 },
  // Lido a 16/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): bloco 976094 (camada 39, alice e bob).
  976094: { id: '00000000000000000001113df92197d068311ccc9e93967f5f00ae2d6a31ef44', merkle_root: 'a5260ff6ab0b24a3dd5e45593af0bb8b31a76b3a81972d766e72e660c7f77943', timestamp: 1794815420 },
  // Lido a 17/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): 976105 (camada 39, finney), 976108 e 976167 (camada 40), 976183, 976185 e 976193 (camada 41).
  976105: { id: '00000000000000000001e4b55d4c5274c6b0fefab616b13d7e980c24496b6285', merkle_root: '39ca8319701b9df0a5ac8c376f94d6613cdd1dc877b116f6c50a109a7698529f', timestamp: 1794823189 },
  976108: { id: '000000000000000000015f2f2fe96b86ece7cf7d0cf395129117dd1903090902', merkle_root: '9a9f1c315b5b50aaee05acab6cd46084ac5f60fc422b009a9129a882b585e651', timestamp: 1794826759 },
  976167: { id: '000000000000000000007fd80b24522f76d511ccade462f11fab6254ad7a68cb', merkle_root: '8214ca5c300f0d06693e539f0b1b5a563ec1fd4247d92862d8efb5a6f55f0c43', timestamp: 1794852874 },
  976183: { id: '00000000000000000000ef300c7158d9f6b99c6ca59ec3b9126218cf1259bde9', merkle_root: '3f502e93b96383e16a6528802baf88f85a61778dffb8460f7444e06fcfb00fb3', timestamp: 1794862079 },
  976185: { id: '0000000000000000000090273aadeee80858fdcd3b929e1bdec749a5c41535aa', merkle_root: '6a2ef0c6f69233ce6cd25b1184888398224a48aa375f8b4b68e575786cf3c1d7', timestamp: 1794863029 },
  976193: { id: '00000000000000000001d2ab932f3118d4d4cc110699a85ad25912c4f5be791c', merkle_root: '0b8dae9d42943abe3a086577f6e6a49ff0b222f52b0b39ad69f823ea612c2f6a', timestamp: 1794868387 },
  // Lido a 17/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): 976251 (camada 42, alice e bob) e 976258 (camada 42, finney).
  976251: { id: '00000000000000000000804c0275ecca61a6902558817a405e3c380b525239ba', merkle_root: 'f5bcc9ecc709256134638531d5b847aa4563255e69cdb5a01e22f59e216b02be', timestamp: 1794905617 },
  976258: { id: '00000000000000000001a11f14f8201989787d4b0376aeb5c65c5d3706720595', merkle_root: 'af8deec213cf6f5e9198de4b6e99b0715557c56104dbd2d0f97028715db0e1d3', timestamp: 1794911868 },
  // Lido a 20/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): 976320 (camada 43, bob) e 976325 (camada 43, alice e finney).
  976320: { id: '000000000000000000014f58b6556978062b8480a7348c7d21af5531f793e4f5', merkle_root: 'f9594bb0eb768769e47eae76ca338caa54807978398b44406b7f0398431045b9', timestamp: 1794948493 },
  976325: { id: '00000000000000000001d657c64a66e6f846b4eca60352c47c176a74f5d0dd2a', merkle_root: '34eee520504b5a921f8ee33a91f78993531e17e52e1d2c4fdeaffc1a20d36607', timestamp: 1794951696 },
  // Lido a 21/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): 976905 (camada 44, alice e bob) e 976912 (camada 44, finney).
  976905: { id: '0000000000000000000212fa8eec49625a310f459cd6dae1855f33fe9dbff9e8', merkle_root: '48833c43f95400fdd8dfc79d9ec642094d41021b211210867077b08a3b1ef13b', timestamp: 1795264704 },
  976912: { id: '000000000000000000000159a1c4ac9306cf0b12d01c34e87c07853df262088d', merkle_root: 'da8bd36b54537df9aa96443bd8a1d056c1eff835a7e034e30ad91274161f6857', timestamp: 1795268578 },
  // Lido a 22/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): 976947 (camada 45, alice), 976951 (bob) e 976961 (finney).
  976947: { id: '0000000000000000000133d594d38de62431ee3a39cee48ca8ba7ee6ee2d8704', merkle_root: 'bf6818a1d7f0101fa24930c64200e0e6b94b916de3a30a356ad117e5734aa704', timestamp: 1795295233 },
  976951: { id: '000000000000000000004dc2f9cf4a2a36ab3be740551276676568fbe117b75e', merkle_root: 'e71f390e5c74e3d41c40f20ab77cb8e32f553592f477a349714b3d1fe6245d19', timestamp: 1795297487 },
  976961: { id: '00000000000000000000afe541c7e13902bbe4d23a2cfd722e6a6ca50c1cad20', merkle_root: '48cfc5a75cc896bff45ae71ef2633b038a132923bc38afb154fc6eb171a8368f', timestamp: 1795303208 },
  // Lido a 23/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): 977093 (camada 46, alice), 977095 (bob) e 977129 (finney).
  977093: { id: '00000000000000000000405b49860a05f3429389c4dcecfe7589b6ff4d6c5651', merkle_root: '1c85c0c4e0223e5533d9addcd306fcd57be9332c2aef2b5da9434e9d9c292450', timestamp: 1795377873 },
  977095: { id: '0000000000000000000083ed9e7de2183f57b755bf82858493bc90489c20ac67', merkle_root: '3e687734a8541730f819a10dd92eb31c075d23c0143b3064a18bcf86651839d6', timestamp: 1795378433 },
  977129: { id: '0000000000000000000073d800359328d830870852cbea1d37e2cc2c54a2965a', merkle_root: '7984abf9012f7f020819f31c41fb1b0fa7807f55062233045768260b146b7450', timestamp: 1795396373 },
  // Lido a 30/11/2026 em blockstream.info e mempool.space (as duas fontes concordam; kit/blocos.mjs): 978180 (camada 47, alice e bob).
  978180: { id: '00000000000000000000fa3049be4d0d78037700693d34704d63c6032e99d3ec', merkle_root: 'b725655fe7ec87a8be3f7d69b3a0f7b86be1eaf89b0a92f59be271760e1cebe4', timestamp: 1796034802 },
};
const recibos = { oro: fs.readFileSync('ancora/oro-v1.ots'), raiz: fs.readFileSync('ancora/raiz-registos.ots'), raiz2: fs.readFileSync('ancora/raiz-registos-2.ots'), raiz9: fs.readFileSync('ancora/raiz-registos-9.ots'), raiz10: fs.readFileSync('ancora/raiz-registos-10.ots'), raiz11: fs.readFileSync('ancora/raiz-registos-11.ots'), raiz12: fs.readFileSync('ancora/raiz-registos-12.ots'), raiz13: fs.readFileSync('ancora/raiz-registos-13.ots'), raiz14: fs.readFileSync('ancora/raiz-registos-14.ots'), raiz15: fs.readFileSync('ancora/raiz-registos-15.ots'), raiz16: fs.readFileSync('ancora/raiz-registos-16.ots'), raiz17: fs.readFileSync('ancora/raiz-registos-17.ots'), raiz18: fs.readFileSync('ancora/raiz-registos-18.ots'), raiz19: fs.readFileSync('ancora/raiz-registos-19.ots'), raiz20: fs.readFileSync('ancora/raiz-registos-20.ots'), raiz21: fs.readFileSync('ancora/raiz-registos-21.ots'), raiz22: fs.readFileSync('ancora/raiz-registos-22.ots'), raiz23: fs.readFileSync('ancora/raiz-registos-23.ots'), raiz24: fs.readFileSync('ancora/raiz-registos-24.ots'), raiz25: fs.readFileSync('ancora/raiz-registos-25.ots'), raiz26: fs.readFileSync('ancora/raiz-registos-26.ots'), raiz27: fs.readFileSync('ancora/raiz-registos-27.ots'), raiz28: fs.readFileSync('ancora/raiz-registos-28.ots'), raiz29: fs.readFileSync('ancora/raiz-registos-29.ots'), raiz30: fs.readFileSync('ancora/raiz-registos-30.ots'), raiz31: fs.readFileSync('ancora/raiz-registos-31.ots'), raiz32: fs.readFileSync('ancora/raiz-registos-32.ots'), raiz33: fs.readFileSync('ancora/raiz-registos-33.ots'), raiz34: fs.readFileSync('ancora/raiz-registos-34.ots'), raiz35: fs.readFileSync('ancora/raiz-registos-35.ots'), raiz38: fs.readFileSync('ancora/raiz-registos-38.ots'), raiz39: fs.readFileSync('ancora/raiz-registos-39.ots'), raiz40: fs.readFileSync('ancora/raiz-registos-40.ots'), raiz41: fs.readFileSync('ancora/raiz-registos-41.ots'), raiz42: fs.readFileSync('ancora/raiz-registos-42.ots'), raiz43: fs.readFileSync('ancora/raiz-registos-43.ots'), raiz44: fs.readFileSync('ancora/raiz-registos-44.ots'), raiz45: fs.readFileSync('ancora/raiz-registos-45.ots'), raiz46: fs.readFileSync('ancora/raiz-registos-46.ots'), raiz47: fs.readFileSync('ancora/raiz-registos-47.ots') };

// fetcher simulado; `mut` permite estragar uma das fontes.
function fetcherCom(mut = {}) {
  return async (url, json) => {
    const fonte = url.includes('blockstream') ? 'blockstream' : 'mempool';
    const m = url.match(/block-height\/(\d+)/);
    if (m) {
      const h = Number(m[1]);
      return (mut[fonte]?.hash?.(h) ?? BLOCOS[h].id);
    }
    const hash = url.split('/block/')[1];
    const alt = Object.keys(BLOCOS).find((h) => BLOCOS[h].id === hash) ?? Object.keys(BLOCOS).find((h) => hash === mut[fonte]?.hash?.(Number(h)));
    const b = BLOCOS[alt] ?? BLOCOS[972115];
    const base = { id: hash, height: Number(alt ?? 972115), merkle_root: b.merkle_root, timestamp: b.timestamp };
    return json ? { ...base, ...(mut[fonte]?.bloco?.(base) ?? {}) } : '';
  };
}

const ok1 = await conferirBlocos(recibos.oro, { fetcher: fetcherCom() });
const ok2 = await conferirBlocos(recibos.raiz, { fetcher: fetcherCom() });
assert.equal(ok1.length, 3);
assert.deepEqual(ok2.map((b) => b.altura), [972151, 972155, 972195]);
const ok3 = await conferirBlocos(recibos.raiz2, { fetcher: fetcherCom() });
assert.deepEqual(ok3.map((b) => b.altura), [972280, 972285, 972300]);
const ok9 = await conferirBlocos(recibos.raiz9, { fetcher: fetcherCom() });
assert.deepEqual(ok9.map((b) => b.altura), [973223]);
const ok10 = await conferirBlocos(recibos.raiz10, { fetcher: fetcherCom() });
assert.deepEqual(ok10.map((b) => b.altura), [973225]);
const ok11 = await conferirBlocos(recibos.raiz11, { fetcher: fetcherCom() });
assert.deepEqual(ok11.map((b) => b.altura), [973289, 973294]);
const ok12 = await conferirBlocos(recibos.raiz12, { fetcher: fetcherCom() });
assert.deepEqual(ok12.map((b) => b.altura), [973290, 973294]);
const ok13 = await conferirBlocos(recibos.raiz13, { fetcher: fetcherCom() });
assert.deepEqual(ok13.map((b) => b.altura), [973423, 973405, 973414]);
const ok14 = await conferirBlocos(recibos.raiz14, { fetcher: fetcherCom() });
assert.deepEqual(ok14.map((b) => b.altura), [973675, 973676, 973699]);
const ok15 = await conferirBlocos(recibos.raiz15, { fetcher: fetcherCom() });
assert.deepEqual(ok15.map((b) => b.altura), [973948, 973948]);
const ok16 = await conferirBlocos(recibos.raiz16, { fetcher: fetcherCom() });
assert.deepEqual(ok16.map((b) => b.altura), [974024, 974024, 974047]);
const ok17 = await conferirBlocos(recibos.raiz17, { fetcher: fetcherCom() });
assert.deepEqual(ok17.map((b) => b.altura), [974107, 974107]);
const ok18 = await conferirBlocos(recibos.raiz18, { fetcher: fetcherCom() });
assert.deepEqual(ok18.map((b) => b.altura), [974120, 974120]);
const ok19 = await conferirBlocos(recibos.raiz19, { fetcher: fetcherCom() });
assert.deepEqual(ok19.map((b) => b.altura), [974134, 974134]);
const ok20 = await conferirBlocos(recibos.raiz20, { fetcher: fetcherCom() });
assert.deepEqual(ok20.map((b) => b.altura), [974139, 974139]);
const ok21 = await conferirBlocos(recibos.raiz21, { fetcher: fetcherCom() });
assert.deepEqual(ok21.map((b) => b.altura), [974170, 974170]);
const ok22 = await conferirBlocos(recibos.raiz22, { fetcher: fetcherCom() });
assert.deepEqual(ok22.map((b) => b.altura), [974176, 974176]);
const ok23 = await conferirBlocos(recibos.raiz23, { fetcher: fetcherCom() });
assert.deepEqual(ok23.map((b) => b.altura), [974194, 974194]);
const ok24 = await conferirBlocos(recibos.raiz24, { fetcher: fetcherCom() });
assert.deepEqual(ok24.map((b) => b.altura), [974194, 974194]);
const ok25 = await conferirBlocos(recibos.raiz25, { fetcher: fetcherCom() });
assert.deepEqual(ok25.map((b) => b.altura), [974195, 974195]);
const ok26 = await conferirBlocos(recibos.raiz26, { fetcher: fetcherCom() });
assert.deepEqual(ok26.map((b) => b.altura), [974230, 974230]);
const ok27 = await conferirBlocos(recibos.raiz27, { fetcher: fetcherCom() });
assert.deepEqual(ok27.map((b) => b.altura), [974236, 974236]);
const ok28 = await conferirBlocos(recibos.raiz28, { fetcher: fetcherCom() });
assert.deepEqual(ok28.map((b) => b.altura), [974245, 974245]);
const ok29 = await conferirBlocos(recibos.raiz29, { fetcher: fetcherCom() });
assert.deepEqual(ok29.map((b) => b.altura), [974255, 974255, 974257]);
const ok30 = await conferirBlocos(recibos.raiz30, { fetcher: fetcherCom() });
assert.deepEqual(ok30.map((b) => b.altura), [974372, 974372, 974389]);
const ok31 = await conferirBlocos(recibos.raiz31, { fetcher: fetcherCom() });
assert.deepEqual(ok31.map((b) => b.altura), [974918, 974919, 974947]);
const ok32 = await conferirBlocos(recibos.raiz32, { fetcher: fetcherCom() });
assert.deepEqual(ok32.map((b) => b.altura), [975215, 975226, 975226]);
const ok33 = await conferirBlocos(recibos.raiz33, { fetcher: fetcherCom() });
assert.deepEqual(ok33.map((b) => b.altura), [975298, 975294, 975310]);
const ok34 = await conferirBlocos(recibos.raiz34, { fetcher: fetcherCom() });
assert.deepEqual(ok34.map((b) => b.altura), [975469, 975462, 975464]);
const ok35 = await conferirBlocos(recibos.raiz35, { fetcher: fetcherCom() });
assert.deepEqual(ok35.map((b) => b.altura), [975532, 975532, 975540]);
const ok38 = await conferirBlocos(recibos.raiz38, { fetcher: fetcherCom() });
assert.deepEqual(ok38.map((b) => b.altura), [975709, 975712, 975715]);
const ok39 = await conferirBlocos(recibos.raiz39, { fetcher: fetcherCom() });
assert.deepEqual(ok39.map((b) => b.altura), [976094, 976105, 976094]);
const ok40 = await conferirBlocos(recibos.raiz40, { fetcher: fetcherCom() });
assert.deepEqual(ok40.map((b) => b.altura), [976108, 976108, 976167]);
const ok41 = await conferirBlocos(recibos.raiz41, { fetcher: fetcherCom() });
assert.deepEqual(ok41.map((b) => b.altura), [976183, 976185, 976193]);
const ok42 = await conferirBlocos(recibos.raiz42, { fetcher: fetcherCom() });
assert.deepEqual(ok42.map((b) => b.altura), [976251, 976251, 976258]);
const ok43 = await conferirBlocos(recibos.raiz43, { fetcher: fetcherCom() });
assert.deepEqual(ok43.map((b) => b.altura), [976325, 976320, 976325]);
const ok44 = await conferirBlocos(recibos.raiz44, { fetcher: fetcherCom() });
assert.deepEqual(ok44.map((b) => b.altura), [976905, 976905, 976912]);
const ok45 = await conferirBlocos(recibos.raiz45, { fetcher: fetcherCom() });
assert.deepEqual(ok45.map((b) => b.altura), [976947, 976951, 976961]);
const ok46 = await conferirBlocos(recibos.raiz46, { fetcher: fetcherCom() });
assert.deepEqual(ok46.map((b) => b.altura), [977093, 977095, 977129]);
const ok47 = await conferirBlocos(recibos.raiz47, { fetcher: fetcherCom() });
assert.deepEqual(ok47.map((b) => b.altura), [978180, 978180]);
console.log(`Blocos conferidos com duas fontes: ${ok1.length + ok2.length + ok3.length + ok9.length + ok10.length + ok11.length + ok12.length + ok13.length + ok14.length + ok15.length + ok16.length + ok17.length + ok18.length + ok19.length + ok20.length + ok21.length + ok22.length + ok23.length + ok24.length + ok25.length + ok26.length + ok27.length + ok28.length + ok29.length + ok30.length + ok31.length + ok32.length + ok33.length + ok34.length + ok35.length + ok38.length + ok39.length + ok40.length + ok41.length + ok42.length + ok43.length + ok44.length + ok45.length + ok46.length + ok47.length} atestações.`);

// Da camada 48 em diante os cabeçalhos lidos são dados (scripts/fixtures/blocos.json, escrito por `camada.mjs juntar`
// só depois de as duas fontes concordarem): cada camada confirmada confere-se sem editar este ficheiro.
const lidos = fs.existsSync('scripts/fixtures/blocos.json') ? JSON.parse(fs.readFileSync('scripts/fixtures/blocos.json', 'utf8')) : {};
let genericas = 0;
for (let n = 48; fs.existsSync(`ancora/raiz-registos-${n}.json`); n++) {
  const man = JSON.parse(fs.readFileSync(`ancora/raiz-registos-${n}.json`, 'utf8'));
  if (man.estado !== 'confirmado_bitcoin') continue;
  const ok = await conferirBlocos(fs.readFileSync(`ancora/raiz-registos-${n}.ots`), { fetcher: async (url, json) => {
    const h = url.match(/block-height\/(\d+)/);
    if (h) { assert.ok(lidos[h[1]], `camada ${n}: falta o cabeçalho lido do bloco ${h[1]}`); return lidos[h[1]].id; }
    const [altura, b] = Object.entries(lidos).find(([, v]) => url.endsWith(`/block/${v.id}`));
    return { height: Number(altura), ...b };
  } });
  assert.equal(Math.min(...ok.map((b) => b.altura)), man.altura_bitcoin, `camada ${n}: altura do manifesto`);
  genericas += ok.length;
}
console.log(`Atestações das camadas 48 em diante conferidas a partir dos cabeçalhos lidos: ${genericas}.`);

const rejeita = async (nome, fn) => { await assert.rejects(fn, undefined, `estrago não apanhado: ${nome}`); };
await rejeita('raiz de Merkle de uma fonte alterada', () => conferirBlocos(recibos.oro, { fetcher: fetcherCom({ mempool: { bloco: () => ({ merkle_root: '0'.repeat(64) }) } }) }));
await rejeita('as duas fontes com a mesma raiz errada', () => conferirBlocos(recibos.oro, { fetcher: fetcherCom({ mempool: { bloco: () => ({ merkle_root: 'a'.repeat(64) }) }, blockstream: { bloco: () => ({ merkle_root: 'a'.repeat(64) }) } }) }));
await rejeita('raiz em ordem de exploração, sem inverter, tomada por igual', () => conferirBlocos(recibos.oro, { fetcher: fetcherCom({ mempool: { bloco: (b) => ({ merkle_root: Buffer.from(b.merkle_root, 'hex').reverse().toString('hex') }) }, blockstream: { bloco: (b) => ({ merkle_root: Buffer.from(b.merkle_root, 'hex').reverse().toString('hex') }) } }) }));
await rejeita('fontes discordam do hash', () => conferirBlocos(recibos.oro, { fetcher: fetcherCom({ mempool: { hash: () => 'f'.repeat(64) } }) }));
await rejeita('bloco com altura diferente', () => conferirBlocos(recibos.oro, { fetcher: fetcherCom({ blockstream: { bloco: () => ({ height: 1 }) } }) }));
await rejeita('bloco com id diferente do pedido', () => conferirBlocos(recibos.oro, { fetcher: fetcherCom({ blockstream: { bloco: () => ({ id: 'b'.repeat(64) }) } }) }));
await rejeita('hash de bloco inválido', () => conferirBlocos(recibos.oro, { fetcher: fetcherCom({ blockstream: { hash: () => 'não-é-hash' } }) }));
await rejeita('recibo cortado a meio (sem atestação completa)', () => conferirBlocos(fs.readFileSync('ancora/oro-v1.ots').subarray(0, 635), { fetcher: fetcherCom() }));
await rejeita('recibo truncado', () => conferirBlocos(recibos.oro.subarray(0, 300), { fetcher: fetcherCom() }));
console.log('Estragos propositados apanhados: 9.');
