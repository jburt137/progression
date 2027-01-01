'use strict';
function proposalLines(id){
  return document.getElementById(id).value.split(/\n|,/).map(function(x){return x.trim()}).filter(Boolean);
}
function itemProposal(){
  var year=document.getElementById('proposal-item-year').value;
  return {type:'item',
    catalogId:document.getElementById('proposal-item-catalog').value,
    dimensionId:document.getElementById('proposal-item-dimension').value,
    title:document.getElementById('proposal-item-title').value.trim(),
    year:year===''?null:Number(year),
    note:document.getElementById('proposal-item-note').value.trim(),
    source:document.getElementById('proposal-item-source').value.trim()};
}
function progressionProposal(){
  return {type:'progression',
    title:document.getElementById('proposal-progression-title').value.trim(),
    category:document.getElementById('proposal-progression-category').value.trim(),
    description:document.getElementById('proposal-progression-description').value.trim(),
    dimensions:proposalLines('proposal-progression-dimensions'),
    starterItems:proposalLines('proposal-progression-starters'),
    why:document.getElementById('proposal-progression-why').value.trim()};
}
function validateProposal(kind,payload){
  if(kind==='item'){
    if(!payload.catalogId||!payload.dimensionId)return 'Choose a saga/catalog and dimension.';
    if(!payload.title)return 'Enter the item title.';
    if(payload.year!==null&&(!Number.isInteger(payload.year)||payload.year<1800||payload.year>2100))return 'Year must be between 1800 and 2100.';
  }else{
    if(!payload.title)return 'Enter the progression title.';
    if(!payload.description)return 'Describe the complete set people would track.';
    if(!payload.dimensions.length)return 'Add at least one dimension.';
  }
  return '';
}
function downloadProposal(kind,payload){
  var blob=new Blob([JSON.stringify(payload,null,2)+'\n'],{type:'application/json;charset=utf-8'});
  var url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='progression-'+kind+'-proposal.json';document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(url)},1000);
}
function submitProposal(kind,endpoint,payload,msg,button){
  var problem=validateProposal(kind,payload);
  if(problem){msg.textContent=problem;return}
  button.disabled=true;msg.textContent='Submitting proposal…';
  fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)})
    .then(function(res){return res.text().then(function(text){
      var data=null;try{data=JSON.parse(text)}catch(e){}
      if(res.ok&&data&&data.ok){
        var label=data.kind==='pull-request'?'pull request':(data.kind==='issue'?'GitHub issue':'proposal');
        if(data.url&&/^https:\/\/github\.com\//.test(data.url)){
          msg.innerHTML='Proposal submitted for maintainer review: <a href="'+esc(data.url)+'" target="_blank" rel="noopener">'+label+(data.number?' #'+esc(data.number):'')+'</a>.';
        }else{
          msg.textContent='Proposal submitted for maintainer review as a '+label+'.';
        }
      }else if(res.status===401){
        msg.textContent='Sign in to Progression to submit a proposal. Requests are limited to 3 per day across all request areas.';
      }else if(res.status===429){
        msg.textContent=(data&&data.error)?data.error:'Daily request limit reached (3 per day across all request areas). Try again tomorrow.';
      }else if(res.status===404||res.status===503||(data&&data.code==='backend_not_configured')){
        msg.textContent='Backend not configured yet, so nothing was submitted. Download the proposal JSON and submit it later.';
      }else{
        msg.textContent=(data&&data.error)?('Could not submit proposal: '+data.error):'Could not submit proposal. Download the proposal JSON instead.';
      }
    })})
    .catch(function(){msg.textContent='Backend not configured yet, so nothing was submitted. Download the proposal JSON and submit it later.'})
    .then(function(){button.disabled=false});
}
function syncProposalDimensions(){
  var catalogId=document.getElementById('proposal-item-catalog').value;
  var catalog=universes.filter(function(u){return u.id===catalogId})[0];
  var dimensionSelect=document.getElementById('proposal-item-dimension');
  dimensionSelect.innerHTML=catalog?catalog.dimensions.map(function(d){
    return '<option value="'+esc(d.id)+'">'+esc(d.name)+'</option>';
  }).join(''):'';
  if(catalog&&catalog.dimensions.length&&!dimensionSelect.value)dimensionSelect.value=catalog.dimensions[0].id;
}
function initProposals(){
  var catalogSelect=document.getElementById('proposal-item-catalog');
  catalogSelect.innerHTML=universes.map(function(u){
    return '<option value="'+esc(u.id)+'">'+esc(u.name)+'</option>';
  }).join('');
  if(universes.length&&!catalogSelect.value)catalogSelect.value=universes[0].id;
  syncProposalDimensions();
  catalogSelect.addEventListener('change',syncProposalDimensions);
  document.getElementById('proposal-item-download').addEventListener('click',function(){
    var payload=itemProposal(),msg=document.getElementById('proposal-item-msg'),problem=validateProposal('item',payload);
    if(problem){msg.textContent=problem;return}
    downloadProposal('item',payload);msg.textContent='Proposal JSON downloaded.';
  });
  document.getElementById('proposal-progression-download').addEventListener('click',function(){
    var payload=progressionProposal(),msg=document.getElementById('proposal-progression-msg'),problem=validateProposal('progression',payload);
    if(problem){msg.textContent=problem;return}
    downloadProposal('progression',payload);msg.textContent='Proposal JSON downloaded.';
  });
  document.getElementById('proposal-item-submit').addEventListener('click',function(){
    submitProposal('item','/api/propose-item',itemProposal(),document.getElementById('proposal-item-msg'),this);
  });
  document.getElementById('proposal-progression-submit').addEventListener('click',function(){
    submitProposal('progression','/api/propose-progression',progressionProposal(),document.getElementById('proposal-progression-msg'),this);
  });
}
