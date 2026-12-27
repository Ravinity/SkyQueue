import json
import os
import unittest
from unittest.mock import patch
import release_pair as r

class PairRelease(unittest.TestCase):
    def test_publish_only_after_every_verified_asset(self):
        assets=r.validate(r.ROOT/'dist')
        commit='a'*40; tag='v'+r.VERSION
        draft={'id':42,'tag_name':tag,'draft':True,'prerelease':False,'target_commitish':commit}
        uploaded=[]
        calls=[]
        def gh(*args):
            calls.append(args)
            if args[:2]==('release','create'):
                self.assertEqual(args[2],tag)
                self.assertEqual(set(args[3:8]),{str(a['path']) for a in assets.values()})
                self.assertIn(commit,args)
                self.assertIn('--latest',args)
                uploaded.extend({'name':n,'state':'uploaded','size':a['size'],'digest':a['digest']} for n,a in assets.items())
                return 'https://github.com/'+r.REPO+'/releases/tag/'+tag
            if args[0]=='api' and args[1].endswith('/latest'):return json.dumps({**draft,'draft':False})
            raise AssertionError(args)
        with patch.dict(os.environ,{'GITHUB_REPOSITORY':r.REPO,'GITHUB_REF':'refs/heads/main','GITHUB_SHA':commit}),patch.object(r,'gh',gh),patch.object(r,'releases',return_value=[]),patch.object(r,'release_assets',side_effect=lambda _:list(uploaded)):
            r.publish(assets)
        self.assertEqual(len(uploaded),5)
        self.assertTrue(any(a[:2]==('release','create') for a in calls))
    def test_incomplete_pair_fails_verification(self):
        assets=r.validate(r.ROOT/'dist')
        self.assertFalse(r.valid_assets([],assets))
        pair=[{'name':n,'state':'uploaded','size':a['size'],'digest':a['digest']} for n,a in assets.items()]
        self.assertTrue(r.valid_assets(pair,assets))
        self.assertFalse(r.valid_assets(pair[:-1],assets))
        pair[0]['digest']='sha256:'+'0'*64
        self.assertFalse(r.valid_assets(pair,assets))
if __name__=='__main__':unittest.main()
